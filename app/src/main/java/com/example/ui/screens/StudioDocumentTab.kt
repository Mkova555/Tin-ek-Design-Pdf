package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.FindReplace
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.LexDefaults
import com.example.media.DocumentPdfExporter
import com.example.ui.LexArhivViewModel
import com.example.ui.components.SelectorDropdown
import com.example.ui.components.formatDateHr
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StudioDocumentTab(
    viewModel: LexArhivViewModel,
    initialArchiveItem: ArchiveItem?
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var title by remember { mutableStateOf(initialArchiveItem?.title ?: "Novi dokument") }
    var rubrika by remember { mutableStateOf(initialArchiveItem?.rubrika ?: "Dokumenti") }
    var content by remember { mutableStateOf(initialArchiveItem?.textContent ?: "") }
    var findText by remember { mutableStateOf("") }
    var replaceText by remember { mutableStateOf("") }
    var showReplace by remember { mutableStateOf(false) }
    var encrypt by remember { mutableStateOf(true) }

    LaunchedEffect(initialArchiveItem) {
        if (initialArchiveItem != null) {
            title = initialArchiveItem.title
            rubrika = initialArchiveItem.rubrika
            if (initialArchiveItem.textContent.isNotBlank()) {
                content = initialArchiveItem.textContent
            } else if (viewModel.vaultManager.hasLocalFile(initialArchiveItem.localFileName) &&
                initialArchiveItem.mimeType.startsWith("text/")
            ) {
                runCatching {
                    viewModel.vaultManager.decryptToBytes(initialArchiveItem.localFileName, initialArchiveItem.encrypted)
                        .toString(Charsets.UTF_8)
                }.onSuccess { content = it }
            }
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching { DocumentPdfExporter.readFromUri(context, uri) }
                    .onSuccess { imported ->
                        title = imported.fileName.substringBeforeLast('.')
                        content = imported.bytes.toString(Charsets.UTF_8)
                        viewModel.notify("Dokument učitan u uređivač.")
                    }
                    .onFailure { viewModel.notify("Greška pri učitavanju: ${it.localizedMessage}") }
            }
        }
    }

    val wordCount = remember(content) {
        content.trim().split(Regex("\\s+")).count { it.isNotBlank() }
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
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Uređivač dokumenata", style = MaterialTheme.typography.titleMedium)
                    OutlinedButton(
                        onClick = { importLauncher.launch(arrayOf("text/*")) },
                        modifier = Modifier.testTag("studio_import_doc_button")
                    ) {
                        Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Uvezi TXT/MD")
                    }
                }

                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naslov dokumenta") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                SelectorDropdown(
                    label = "Rubrika",
                    selected = rubrika,
                    options = (LexDefaults.defaultRubrike + "Dokumenti").distinct(),
                    onSelected = { rubrika = it }
                )

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    FilterChip(
                        selected = false,
                        onClick = {
                            content = "Datum: ${formatDateHr(System.currentTimeMillis())}\n\n$content"
                        },
                        label = { Text("+ Datum") }
                    )
                    FilterChip(
                        selected = false,
                        onClick = {
                            content += "\n\nNapomena o povjerljivosti: Ovaj dokument sadrži povjerljive podatke zaštićene odvjetničkom/poslovnom tajnom."
                        },
                        label = { Text("+ Klauzula tajnosti") }
                    )
                    FilterChip(
                        selected = false,
                        onClick = {
                            content += "\n\nOvlašteni potpisnik:\n_________________________"
                        },
                        label = { Text("+ Potpisni blok") }
                    )
                    FilterChip(
                        selected = showReplace,
                        onClick = { showReplace = !showReplace },
                        leadingIcon = { Icon(Icons.Rounded.FindReplace, contentDescription = null, modifier = Modifier.size(16.dp)) },
                        label = { Text("Zamijeni tekst") }
                    )
                }

                if (showReplace) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = findText,
                            onValueChange = { findText = it },
                            label = { Text("Pronađi") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = replaceText,
                            onValueChange = { replaceText = it },
                            label = { Text("Zamijeni s") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Button(
                        onClick = {
                            if (findText.isNotEmpty()) {
                                content = content.replace(findText, replaceText)
                                viewModel.notify("Tekst zamijenjen.")
                            }
                        },
                        enabled = findText.isNotEmpty()
                    ) {
                        Text("Primijeni zamjenu")
                    }
                }

                OutlinedTextField(
                    value = content,
                    onValueChange = { content = it },
                    label = { Text("Sadržaj dokumenta") },
                    minLines = 10,
                    maxLines = 20,
                    modifier = Modifier.fillMaxWidth()
                )

                Text(
                    text = "Riječi: $wordCount  •  Znakova: ${content.length}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("AES-256 enkripcija u trezoru", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = encrypt, onCheckedChange = { encrypt = it })
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = {
                            val safeTitle = title.trim().ifEmpty { "Dokument" }
                            val pdf = DocumentPdfExporter.generateTextPdf(
                                title = safeTitle,
                                subtitle = rubrika,
                                metaLines = emptyList(),
                                bodyText = content
                            )
                            viewModel.saveBytesToVault(
                                plainBytes = pdf,
                                title = safeTitle,
                                rubrika = rubrika,
                                itemType = ArchiveItemType.DOCUMENT,
                                fileName = "${safeTitle.take(30)}.pdf",
                                mimeType = "application/pdf",
                                textContent = content,
                                encrypt = encrypt
                            )
                        },
                        enabled = content.isNotBlank() || title.isNotBlank()
                    ) {
                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Spremi u arhiv")
                    }
                    OutlinedButton(
                        onClick = {
                            val safeTitle = title.trim().ifEmpty { "Dokument" }
                            val pdf = DocumentPdfExporter.generateTextPdf(
                                title = safeTitle,
                                subtitle = rubrika,
                                metaLines = emptyList(),
                                bodyText = content
                            )
                            viewModel.requestDownload("${safeTitle.take(30)}.pdf", "application/pdf", pdf)
                        }
                    ) {
                        Icon(Icons.Rounded.PictureAsPdf, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Preuzmi PDF")
                    }
                    OutlinedButton(
                        onClick = {
                            val safeTitle = title.trim().ifEmpty { "Dokument" }
                            viewModel.requestDownload("${safeTitle.take(30)}.txt", "text/plain", content.toByteArray(Charsets.UTF_8))
                        }
                    ) {
                        Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("TXT")
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}
