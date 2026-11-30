package com.example.ui.screens

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.RotateLeft
import androidx.compose.material.icons.automirrored.rounded.RotateRight
import androidx.compose.material.icons.automirrored.rounded.Undo
import androidx.compose.material.icons.rounded.Brush
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Flip
import androidx.compose.material.icons.rounded.HideSource
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.LexDefaults
import com.example.media.CropAspectPreset
import com.example.media.DocumentPdfExporter
import com.example.media.ImageEditConfig
import com.example.media.ImageEditorProcessor
import com.example.media.NormalizedStroke
import com.example.ui.LexArhivViewModel
import com.example.ui.components.LexEmptyState
import com.example.ui.components.SelectorDropdown
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StudioImageTab(
    viewModel: LexArhivViewModel,
    initialArchiveItem: ArchiveItem?
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var title by remember { mutableStateOf(initialArchiveItem?.title ?: "Uređena slika") }
    var rubrika by remember { mutableStateOf(initialArchiveItem?.rubrika ?: "Slike i video") }
    var sourceBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var previewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var config by remember { mutableStateOf(ImageEditConfig()) }

    var drawMode by remember { mutableStateOf("NONE") } // NONE, PEN, REDACT
    val strokes = remember { mutableStateListOf<NormalizedStroke>() }
    val activeStrokePoints = remember { mutableStateListOf<Pair<Float, Float>>() }

    LaunchedEffect(initialArchiveItem) {
        if (initialArchiveItem != null && viewModel.vaultManager.hasLocalFile(initialArchiveItem.localFileName)) {
            runCatching {
                val bytes = viewModel.vaultManager.decryptToBytes(initialArchiveItem.localFileName, initialArchiveItem.encrypted)
                ImageEditorProcessor.decodeScaledBitmap(bytes)
            }.onSuccess { bmp ->
                if (bmp != null) {
                    sourceBitmap = bmp
                    title = "${initialArchiveItem.title} (uređeno)"
                    config = ImageEditConfig()
                    strokes.clear()
                }
            }
        }
    }

    LaunchedEffect(sourceBitmap, config, strokes.size) {
        val src = sourceBitmap ?: return@LaunchedEffect
        previewBitmap = withContext(Dispatchers.Default) {
            ImageEditorProcessor.applyEdits(src, config, strokes.toList())
        }
    }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val data = DocumentPdfExporter.readFromUri(context, uri)
                    val bmp = ImageEditorProcessor.decodeScaledBitmap(data.bytes)
                    data.fileName to bmp
                }.onSuccess { (name, bmp) ->
                    if (bmp != null) {
                        sourceBitmap = bmp
                        title = name.substringBeforeLast('.')
                        config = ImageEditConfig()
                        strokes.clear()
                    } else {
                        viewModel.notify("Odabrana datoteka nije valjana slika.")
                    }
                }.onFailure { viewModel.notify("Greška pri učitavanju slike: ${it.localizedMessage}") }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 720.dp),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Uređivač slika i redakcija", style = MaterialTheme.typography.titleMedium)
                    Button(
                        onClick = {
                            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        modifier = Modifier.testTag("studio_pick_image_button")
                    ) {
                        Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Uvezi sliku")
                    }
                }

                val currentBmp = previewBitmap
                if (currentBmp == null) {
                    LexEmptyState(
                        title = "Nema učitane slike",
                        subtitle = "Uvezite fotografiju dokumenta ili dokaza za rotaciju, obrezivanje, crno-bijeli sken i crnu redakciju podataka.",
                        actionLabel = "Odaberi sliku",
                        onAction = {
                            photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        }
                    )
                } else {
                    val ratio = (currentBmp.width.toFloat() / currentBmp.height.toFloat()).coerceIn(0.45f, 2.2f)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(ratio)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.Black)
                            .pointerInput(drawMode) {
                                if (drawMode != "NONE") {
                                    detectDragGestures(
                                        onDragStart = { offset ->
                                            activeStrokePoints.clear()
                                            val nx = (offset.x / size.width).coerceIn(0f, 1f)
                                            val ny = (offset.y / size.height).coerceIn(0f, 1f)
                                            activeStrokePoints.add(nx to ny)
                                        },
                                        onDrag = { change, _ ->
                                            val nx = (change.position.x / size.width).coerceIn(0f, 1f)
                                            val ny = (change.position.y / size.height).coerceIn(0f, 1f)
                                            activeStrokePoints.add(nx to ny)
                                        },
                                        onDragEnd = {
                                            if (activeStrokePoints.size >= 2) {
                                                strokes.add(
                                                    NormalizedStroke(
                                                        points = activeStrokePoints.toList(),
                                                        colorArgb = if (drawMode == "REDACT") AndroidColor.BLACK else AndroidColor.rgb(184, 38, 30),
                                                        strokeWidthRatio = if (drawMode == "REDACT") 0.03f else 0.012f,
                                                        isRedactionRect = drawMode == "REDACT"
                                                    )
                                                )
                                            }
                                            activeStrokePoints.clear()
                                        }
                                    )
                                }
                            }
                    ) {
                        Image(
                            bitmap = currentBmp.asImageBitmap(),
                            contentDescription = "Uređivana slika",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize()
                        )
                        if (activeStrokePoints.size >= 2) {
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                val pts = activeStrokePoints.toList()
                                if (drawMode == "REDACT") {
                                    val l = minOf(pts.first().first, pts.last().first) * size.width
                                    val t = minOf(pts.first().second, pts.last().second) * size.height
                                    val r = maxOf(pts.first().first, pts.last().first) * size.width
                                    val b = maxOf(pts.first().second, pts.last().second) * size.height
                                    drawRect(Color.Black.copy(alpha = 0.75f), Offset(l, t), Size(r - l, b - t))
                                } else {
                                    val p = Path().apply {
                                        moveTo(pts[0].first * size.width, pts[0].second * size.height)
                                        for (i in 1 until pts.size) {
                                            lineTo(pts[i].first * size.width, pts[i].second * size.height)
                                        }
                                    }
                                    drawPath(
                                        path = p,
                                        color = Color.Red,
                                        style = Stroke(width = 8f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                                    )
                                }
                            }
                        }
                    }

                    // Transform controls
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        OutlinedButton(onClick = {
                            config = config.copy(rotationDegrees = (config.rotationDegrees + 270) % 360)
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.RotateLeft, contentDescription = "Rotiraj lijevo")
                        }
                        OutlinedButton(onClick = {
                            config = config.copy(rotationDegrees = (config.rotationDegrees + 90) % 360)
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.RotateRight, contentDescription = "Rotiraj desno")
                        }
                        OutlinedButton(onClick = {
                            config = config.copy(flipHorizontal = !config.flipHorizontal)
                        }) {
                            Icon(Icons.Rounded.Flip, contentDescription = "Zrcali vodoravno")
                        }
                        FilterChip(
                            selected = drawMode == "PEN",
                            onClick = { drawMode = if (drawMode == "PEN") "NONE" else "PEN" },
                            leadingIcon = { Icon(Icons.Rounded.Brush, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Olovka") }
                        )
                        FilterChip(
                            selected = drawMode == "REDACT",
                            onClick = { drawMode = if (drawMode == "REDACT") "NONE" else "REDACT" },
                            leadingIcon = { Icon(Icons.Rounded.HideSource, contentDescription = null, modifier = Modifier.size(16.dp)) },
                            label = { Text("Crna redakcija") }
                        )
                        if (strokes.isNotEmpty()) {
                            OutlinedButton(onClick = { strokes.removeAt(strokes.lastIndex) }) {
                                Icon(Icons.AutoMirrored.Rounded.Undo, contentDescription = "Poništi potez")
                            }
                        }
                    }

                    // Crop Presets
                    Text("Obrezivanje (Omjer)", style = MaterialTheme.typography.labelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CropAspectPreset.entries.forEach { preset ->
                            FilterChip(
                                selected = config.cropPreset == preset,
                                onClick = { config = config.copy(cropPreset = preset) },
                                label = { Text(preset.labelHr) }
                            )
                        }
                    }

                    // Brightness, Contrast, Saturation, B&W Scan
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Crno-bijeli sken dokumenta", style = MaterialTheme.typography.bodyMedium)
                        Switch(
                            checked = config.documentScanBw,
                            onCheckedChange = { config = config.copy(documentScanBw = it) }
                        )
                    }

                    Text("Svjetlina (${config.brightness.toInt()})", style = MaterialTheme.typography.labelMedium)
                    Slider(
                        value = config.brightness,
                        onValueChange = { config = config.copy(brightness = it) },
                        valueRange = -80f..80f
                    )

                    Text("Kontrast (${String.format("%.2f", config.contrast)})", style = MaterialTheme.typography.labelMedium)
                    Slider(
                        value = config.contrast,
                        onValueChange = { config = config.copy(contrast = it) },
                        valueRange = 0.5f..2.0f
                    )

                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Naziv slike") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    SelectorDropdown(
                        label = "Rubrika",
                        selected = rubrika,
                        options = LexDefaults.defaultRubrike,
                        onSelected = { rubrika = it }
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                scope.launch {
                                    val pngBytes = ImageEditorProcessor.encodePng(currentBmp)
                                    val safeTitle = title.trim().ifEmpty { "Slika" }
                                    viewModel.saveBytesToVault(
                                        plainBytes = pngBytes,
                                        title = safeTitle,
                                        rubrika = rubrika,
                                        itemType = ArchiveItemType.IMAGE,
                                        fileName = "${safeTitle.take(30)}.png",
                                        mimeType = "image/png",
                                        encrypt = true
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Spremi u arhiv")
                        }
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    val pngBytes = ImageEditorProcessor.encodePng(currentBmp)
                                    viewModel.requestDownload(
                                        fileName = "${title.trim().ifEmpty { "Slika" }.take(30)}.png",
                                        mimeType = "image/png",
                                        bytes = pngBytes
                                    )
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Preuzmi PNG")
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}
