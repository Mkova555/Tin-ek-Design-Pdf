package com.example.media

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.min
import kotlin.math.roundToInt

enum class CropAspectPreset(val labelHr: String, val ratio: Float?) {
    ORIGINAL("Izvorno", null),
    SQUARE("1:1", 1f),
    FOUR_THREE("4:3", 4f / 3f),
    A4_DOC("A4 Dokument", 210f / 297f),
    SIXTEEN_NINE("16:9", 16f / 9f)
}

data class NormalizedStroke(
    val points: List<Pair<Float, Float>>,
    val colorArgb: Int,
    val strokeWidthRatio: Float,
    val isRedactionRect: Boolean = false
)

data class ImageEditConfig(
    val rotationDegrees: Int = 0,
    val flipHorizontal: Boolean = false,
    val flipVertical: Boolean = false,
    val cropPreset: CropAspectPreset = CropAspectPreset.ORIGINAL,
    val brightness: Float = 0f,     // -100f..100f
    val contrast: Float = 1f,       // 0.5f..2.0f
    val saturation: Float = 1f,     // 0f..2.0f
    val documentScanBw: Boolean = false
)

object ImageEditorProcessor {

    suspend fun decodeScaledBitmap(bytes: ByteArray, maxDimension: Int = 1600): Bitmap? =
        withContext(Dispatchers.IO) {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sampleSize = 1
            while (bounds.outWidth / sampleSize > maxDimension || bounds.outHeight / sampleSize > maxDimension) {
                sampleSize *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        }

    fun applyEdits(
        source: Bitmap,
        config: ImageEditConfig,
        strokes: List<NormalizedStroke>
    ): Bitmap {
        // 1. Rotate & flip
        val matrix = Matrix().apply {
            if (config.rotationDegrees != 0) postRotate(config.rotationDegrees.toFloat())
            val sx = if (config.flipHorizontal) -1f else 1f
            val sy = if (config.flipVertical) -1f else 1f
            if (sx != 1f || sy != 1f) postScale(sx, sy)
        }
        val transformed = if (!matrix.isIdentity) {
            Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
        } else {
            source
        }

        // 2. Center crop to target aspect ratio if requested
        val cropped = config.cropPreset.ratio?.let { targetRatio ->
            val srcW = transformed.width.toFloat()
            val srcH = transformed.height.toFloat()
            val srcRatio = srcW / srcH
            val (cropW, cropH) = if (srcRatio > targetRatio) {
                (srcH * targetRatio).roundToInt().coerceAtLeast(1) to transformed.height
            } else {
                transformed.width to (srcW / targetRatio).roundToInt().coerceAtLeast(1)
            }
            val left = ((transformed.width - cropW) / 2).coerceAtLeast(0)
            val top = ((transformed.height - cropH) / 2).coerceAtLeast(0)
            Bitmap.createBitmap(transformed, left, top, cropW, cropH)
        } ?: transformed

        // 3. ColorMatrix adjustments + strokes
        val output = Bitmap.createBitmap(cropped.width, cropped.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val colorMatrix = ColorMatrix()

        val sat = if (config.documentScanBw) 0f else config.saturation
        colorMatrix.setSaturation(sat)

        val contrast = if (config.documentScanBw) (config.contrast * 1.35f).coerceAtMost(2.2f) else config.contrast
        val translate = (-0.5f * contrast + 0.5f) * 255f + config.brightness
        val contrastMatrix = ColorMatrix(
            floatArrayOf(
                contrast, 0f, 0f, 0f, translate,
                0f, contrast, 0f, 0f, translate,
                0f, 0f, contrast, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        colorMatrix.postConcat(contrastMatrix)

        val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(colorMatrix)
        }
        canvas.drawBitmap(cropped, 0f, 0f, bitmapPaint)

        // 4. Draw user pen/redaction strokes
        val minDim = min(output.width, output.height).toFloat()
        for (stroke in strokes) {
            if (stroke.points.isEmpty()) continue
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = stroke.colorArgb
                style = if (stroke.isRedactionRect) Paint.Style.FILL else Paint.Style.STROKE
                strokeWidth = (stroke.strokeWidthRatio * minDim).coerceAtLeast(4f)
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
            }
            if (stroke.isRedactionRect && stroke.points.size >= 2) {
                val first = stroke.points.first()
                val last = stroke.points.last()
                val l = minOf(first.first, last.first) * output.width
                val t = minOf(first.second, last.second) * output.height
                val r = maxOf(first.first, last.first) * output.width
                val b = maxOf(first.second, last.second) * output.height
                canvas.drawRect(l, t, r, b, strokePaint)
            } else if (stroke.points.size >= 2) {
                val path = Path()
                path.moveTo(stroke.points[0].first * output.width, stroke.points[0].second * output.height)
                for (i in 1 until stroke.points.size) {
                    path.lineTo(stroke.points[i].first * output.width, stroke.points[i].second * output.height)
                }
                canvas.drawPath(path, strokePaint)
            }
        }

        return output
    }

    suspend fun encodePng(bitmap: Bitmap): ByteArray = withContext(Dispatchers.IO) {
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        out.toByteArray()
    }
}
