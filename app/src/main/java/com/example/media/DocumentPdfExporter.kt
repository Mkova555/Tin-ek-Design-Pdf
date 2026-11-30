package com.example.media

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import com.example.data.DeadlineItem
import com.example.data.DirectoryContact
import com.example.data.PlannerTask
import com.example.data.ResolvedCase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ImportedUriData(
    val fileName: String,
    val mimeType: String,
    val bytes: ByteArray
)

object DocumentPdfExporter {

    private val dateFormat = SimpleDateFormat("dd.MM.yyyy.", Locale("hr", "HR"))

    suspend fun readFromUri(context: Context, uri: Uri): ImportedUriData = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val mimeType = resolver.getType(uri) ?: "application/octet-stream"
        var fileName = "datoteka_${System.currentTimeMillis()}"
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) {
                    cursor.getString(idx)?.takeIf { it.isNotBlank() }?.let { fileName = it }
                }
            }
        }
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw IllegalStateException("Nije moguće pročitati odabranu datoteku.")
        ImportedUriData(fileName = fileName, mimeType = mimeType, bytes = bytes)
    }

    suspend fun writeToUri(context: Context, uri: Uri, bytes: ByteArray) = withContext(Dispatchers.IO) {
        context.contentResolver.openOutputStream(uri)?.use { out ->
            out.write(bytes)
            out.flush()
        } ?: throw IllegalStateException("Nije moguće zapisati na odabranu lokaciju.")
    }

    fun shareFile(context: Context, file: File, mimeType: String, chooserTitle: String) {
        val authority = "${context.packageName}.fileprovider"
        val contentUri = FileProvider.getUriForFile(context, authority, file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, contentUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, chooserTitle))
    }

    fun generateTextPdf(
        title: String,
        subtitle: String,
        metaLines: List<String>,
        bodyText: String
    ): ByteArray {
        val doc = PdfDocument()
        val pageWidth = 595
        val pageHeight = 842
        val marginX = 48f
        val maxTextWidth = pageWidth - marginX * 2

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(15, 30, 54)
            textSize = 18f
            typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        }
        val subtitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(184, 134, 43)
            textSize = 11f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
        }
        val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(75, 85, 99)
            textSize = 10.5f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL)
        }
        val bodyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(24, 34, 48)
            textSize = 11.5f
            typeface = Typeface.create(Typeface.SERIF, Typeface.NORMAL)
        }
        val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(184, 134, 43)
            strokeWidth = 1.5f
        }
        val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(120, 128, 140)
            textSize = 9f
        }

        val wrappedLines = wrapParagraphs(bodyText, bodyPaint, maxTextWidth)
        var lineIndex = 0
        var pageNum = 1

        while (lineIndex < wrappedLines.size || pageNum == 1) {
            val pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNum).create()
            val page = doc.startPage(pageInfo)
            val canvas = page.canvas
            var y = 56f

            if (pageNum == 1) {
                canvas.drawText(subtitle.uppercase(Locale("hr", "HR")), marginX, y, subtitlePaint)
                y += 22f
                val titleLines = wrapParagraphs(title, titlePaint, maxTextWidth)
                for (tLine in titleLines) {
                    canvas.drawText(tLine, marginX, y, titlePaint)
                    y += 24f
                }
                y += 4f
                canvas.drawLine(marginX, y, pageWidth - marginX, y, linePaint)
                y += 18f

                for (meta in metaLines) {
                    val mLines = wrapParagraphs(meta, metaPaint, maxTextWidth)
                    for (ml in mLines) {
                        canvas.drawText(ml, marginX, y, metaPaint)
                        y += 15f
                    }
                }
                if (metaLines.isNotEmpty()) {
                    y += 12f
                }
            }

            while (lineIndex < wrappedLines.size && y < pageHeight - 64f) {
                val line = wrappedLines[lineIndex]
                if (line.isNotEmpty()) {
                    canvas.drawText(line, marginX, y, bodyPaint)
                }
                y += 17f
                lineIndex++
            }

            canvas.drawText(
                "LexArhiv  |  Generirano: ${dateFormat.format(Date())}  |  Stranica $pageNum",
                marginX,
                pageHeight - 28f,
                footerPaint
            )
            doc.finishPage(page)
            pageNum++
            if (lineIndex >= wrappedLines.size) break
        }

        val out = ByteArrayOutputStream()
        doc.writeTo(out)
        doc.close()
        return out.toByteArray()
    }

    fun generateDeadlinesReportPdf(deadlines: List<DeadlineItem>): ByteArray {
        val body = buildString {
            if (deadlines.isEmpty()) {
                appendLine("Nema evidentiranih rokova.")
            } else {
                deadlines.sortedBy { it.dueDateEpochMs }.forEachIndexed { idx, d ->
                    val status = if (d.completed) "[ZAVRŠENO]" else "[AKTIVNO]"
                    appendLine("${idx + 1}. $status ${d.title}")
                    appendLine("   Datum roka: ${dateFormat.format(Date(d.dueDateEpochMs))}  |  Prioritet: ${d.resolvedPriority().labelHr}")
                    if (d.caseNumber.isNotBlank() || d.authority.isNotBlank()) {
                        appendLine("   Predmet: ${d.caseNumber.ifBlank { "-" }}  |  Tijelo: ${d.authority.ifBlank { "-" }}")
                    }
                    if (d.notes.isNotBlank()) {
                        appendLine("   Bilješka: ${d.notes}")
                    }
                    appendLine()
                }
            }
        }
        return generateTextPdf(
            title = "Evidencija i praćenje rokova",
            subtitle = "LexArhiv — Izvještaj rokova",
            metaLines = listOf("Ukupno stavki: ${deadlines.size}"),
            bodyText = body
        )
    }

    fun generatePlannerReportPdf(tasks: List<PlannerTask>): ByteArray {
        val body = buildString {
            if (tasks.isEmpty()) {
                appendLine("Nema zadataka u planeru.")
            } else {
                tasks.forEachIndexed { idx, t ->
                    val status = if (t.completed) "[ZAVRŠENO]" else "[U TIJEKU]"
                    appendLine("${idx + 1}. $status ${t.title} (${t.rubrika})")
                    appendLine("   Rok: ${dateFormat.format(Date(t.dueDateEpochMs))}  |  Prioritet: ${t.resolvedPriority().labelHr}")
                    if (t.description.isNotBlank()) appendLine("   Opis: ${t.description}")
                    val checks = t.parsedChecks()
                    if (checks.isNotEmpty()) {
                        appendLine("   Provjeravanja:")
                        checks.forEach { c ->
                            appendLine("     ${if (c.done) "[x]" else "[ ]"} ${c.text}")
                        }
                    }
                    appendLine()
                }
            }
        }
        return generateTextPdf(
            title = "Planer zadataka i provjeravanja",
            subtitle = "LexArhiv — Operativni planer",
            metaLines = listOf("Ukupno zadataka: ${tasks.size}"),
            bodyText = body
        )
    }

    fun generateContactsReportPdf(contacts: List<DirectoryContact>): ByteArray {
        val body = buildString {
            if (contacts.isEmpty()) {
                appendLine("Adresar je prazan.")
            } else {
                contacts.sortedBy { it.name }.forEachIndexed { idx, c ->
                    appendLine("${idx + 1}. ${c.name} [${c.resolvedCategory().labelHr}]")
                    if (c.address.isNotBlank()) appendLine("   Adresa: ${c.address}")
                    if (c.phone.isNotBlank()) appendLine("   Telefon: ${c.phone}")
                    if (c.email.isNotBlank()) appendLine("   E-pošta: ${c.email}")
                    if (c.referenceNumber.isNotBlank()) appendLine("   OIB / Broj: ${c.referenceNumber}")
                    if (c.notes.isNotBlank()) appendLine("   Napomena: ${c.notes}")
                    appendLine()
                }
            }
        }
        return generateTextPdf(
            title = "Adresar i brojevi",
            subtitle = "LexArhiv — Imenik stranaka i institucija",
            metaLines = listOf("Ukupno kontakata: ${contacts.size}"),
            bodyText = body
        )
    }

    fun generateResolvedCasePdf(caseItem: ResolvedCase): ByteArray {
        return generateTextPdf(
            title = caseItem.title,
            subtitle = "Baza uspješno riješenih sporova i tužbi",
            metaLines = listOf(
                "Broj predmeta: ${caseItem.caseNumber}",
                "Vrsta spora: ${caseItem.disputeType}  |  Rubrika: ${caseItem.rubrika}",
                "Sud / Tijelo: ${caseItem.court}",
                "Protustranka: ${caseItem.opposingParty.ifBlank { "-" }}",
                "Ishod: ${caseItem.resolvedOutcome().labelHr}  |  Iznos/Vrijednost: ${caseItem.awardedAmount.ifBlank { "-" }}",
                "Datum rješenja: ${dateFormat.format(Date(caseItem.resolvedDateEpochMs))}"
            ),
            bodyText = caseItem.legalSummary.ifBlank { "Nema dodatnog pravnog obrazloženja." }
        )
    }

    private fun wrapParagraphs(text: String, paint: Paint, maxWidth: Float): List<String> {
        val result = mutableListOf<String>()
        val paragraphs = text.replace("\r\n", "\n").split("\n")
        for (paragraph in paragraphs) {
            if (paragraph.isBlank()) {
                result.add("")
                continue
            }
            val words = paragraph.split(Regex("\\s+"))
            var currentLine = StringBuilder()
            for (word in words) {
                val candidate = if (currentLine.isEmpty()) word else "$currentLine $word"
                if (paint.measureText(candidate) <= maxWidth) {
                    currentLine = StringBuilder(candidate)
                } else {
                    if (currentLine.isNotEmpty()) {
                        result.add(currentLine.toString())
                    }
                    // Handle single super-long token
                    if (paint.measureText(word) > maxWidth) {
                        var chunk = ""
                        for (ch in word) {
                            if (paint.measureText(chunk + ch) > maxWidth && chunk.isNotEmpty()) {
                                result.add(chunk)
                                chunk = "$ch"
                            } else {
                                chunk += ch
                            }
                        }
                        currentLine = StringBuilder(chunk)
                    } else {
                        currentLine = StringBuilder(word)
                    }
                }
            }
            if (currentLine.isNotEmpty()) {
                result.add(currentLine.toString())
            }
        }
        return result
    }
}
