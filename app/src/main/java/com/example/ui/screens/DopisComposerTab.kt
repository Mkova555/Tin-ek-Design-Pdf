package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.AlertDialog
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
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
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
import com.example.data.DirectoryContact
import com.example.data.LexDefaults
import com.example.media.DocumentPdfExporter
import com.example.ui.LexArhivViewModel
import com.example.ui.components.DatePickerField
import com.example.ui.components.SelectorDropdown
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DopisComposerTab(
    viewModel: LexArhivViewModel,
    contacts: List<DirectoryContact>,
    editingItem: ArchiveItem?,
    onClearEditing: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefill by viewModel.dopisPrefill.collectAsStateWithLifecycle()

    var existingId by remember(editingItem) { mutableStateOf(editingItem?.id ?: "") }
    var title by remember(editingItem) { mutableStateOf(editingItem?.title ?: "") }
    var recipient by remember(editingItem) { mutableStateOf(editingItem?.recipientName ?: "") }
    var caseNumber by remember(editingItem) { mutableStateOf(editingItem?.caseNumber ?: "") }
    var rubrika by remember(editingItem) { mutableStateOf(editingItem?.rubrika ?: "Dopisi") }
    var docDateMs by remember(editingItem) { mutableLongStateOf(editingItem?.docDateEpochMs ?: System.currentTimeMillis()) }
    var body by remember(editingItem) { mutableStateOf(editingItem?.textContent ?: "") }
    var notes by remember(editingItem) { mutableStateOf(editingItem?.notes ?: "") }
    var encryptInVault by remember(editingItem) { mutableStateOf(editingItem?.encrypted ?: true) }
    var showContactPicker by remember { mutableStateOf(false) }

    LaunchedEffect(prefill) {
        prefill?.let { (sub, text) ->
            existingId = ""
            title = sub
            body = text
            rubrika = "Dopisi"
            viewModel.clearDopisPrefill()
        }
    }

    val importTxtLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching { DocumentPdfExporter.readFromUri(context, uri) }
                    .onSuccess { imported ->
                        if (title.isBlank()) title = imported.fileName.substringBeforeLast('.')
                        body = imported.bytes.toString(Charsets.UTF_8)
                        viewModel.notify("Tekst dopisa uvezen.")
                    }
                    .onFailure { viewModel.notify("Greška pri uvozu teksta: ${it.localizedMessage}") }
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
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Predlošci dopisa", style = MaterialTheme.typography.titleMedium)
                    if (existingId.isNotBlank()) {
                        TextButton(onClick = {
                            existingId = ""
                            onClearEditing()
                        }) {
                            Text("Novi dopis")
                        }
                    }
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    LexDefaults.dopisTemplates.forEach { tpl ->
                        FilterChip(
                            selected = title == tpl.subject,
                            onClick = {
                                title = tpl.subject
                                rubrika = tpl.rubrika
                                body = tpl.body
                            },
                            label = { Text(tpl.title) }
                        )
                    }
                }

                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Predmet / Naslov dopisa *") },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("dopis_title_input")
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = recipient,
                        onValueChange = { recipient = it },
                        label = { Text("Primatelj (ime, adresa)") },
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(
                        onClick = { showContactPicker = true },
                        modifier = Modifier.height(54.dp)
                    ) {
                        Icon(Icons.Rounded.Contacts, contentDescription = "Odaberi iz imenika")
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = caseNumber,
                        onValueChange = { caseNumber = it },
                        label = { Text("Poslovni broj") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    SelectorDropdown(
                        label = "Rubrika",
                        selected = rubrika,
                        options = LexDefaults.defaultRubrike,
                        onSelected = { rubrika = it },
                        modifier = Modifier.weight(1f)
                    )
                }

                DatePickerField(
                    label = "Datum dopisa",
                    dateEpochMs = docDateMs,
                    onDateSelected = { docDateMs = it }
                )

                OutlinedTextField(
                    value = body,
                    onValueChange = { body = it },
                    label = { Text("Tekst dopisa") },
                    minLines = 8,
                    maxLines = 16,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("dopis_body_input")
                )

                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Interna bilješka") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Šifriraj PDF u trezoru (AES-256)", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = encryptInVault, onCheckedChange = { encryptInVault = it })
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = {
                            viewModel.saveDopis(
                                existingId = existingId,
                                title = title.trim(),
                                recipientName = recipient.trim(),
                                caseNumber = caseNumber.trim(),
                                rubrika = rubrika,
                                docDateEpochMs = docDateMs,
                                body = body,
                                notes = notes.trim(),
                                encryptPdfInVault = encryptInVault
                            )
                        },
                        enabled = title.isNotBlank(),
                        modifier = Modifier.testTag("save_dopis_button")
                    ) {
                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Spremi u arhiv")
                    }

                    OutlinedButton(
                        onClick = {
                            val pdf = DocumentPdfExporter.generateTextPdf(
                                title = title.ifBlank { "Službeni dopis" },
                                subtitle = "Službeni dopis",
                                metaLines = listOfNotNull(
                                    recipient.takeIf { it.isNotBlank() }?.let { "Primatelj: $it" },
                                    caseNumber.takeIf { it.isNotBlank() }?.let { "Poslovni broj: $it" }
                                ),
                                bodyText = body
                            )
                            viewModel.requestDownload(
                                fileName = "${title.ifBlank { "Dopis" }.take(30)}.pdf",
                                mimeType = "application/pdf",
                                bytes = pdf
                            )
                        },
                        enabled = title.isNotBlank() || body.isNotBlank(),
                        modifier = Modifier.testTag("download_dopis_pdf_button")
                    ) {
                        Icon(Icons.Rounded.PictureAsPdf, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Preuzmi PDF")
                    }

                    OutlinedButton(
                        onClick = {
                            viewModel.requestDownload(
                                fileName = "${title.ifBlank { "Dopis" }.take(30)}.txt",
                                mimeType = "text/plain",
                                bytes = body.toByteArray(Charsets.UTF_8)
                            )
                        },
                        enabled = body.isNotBlank()
                    ) {
                        Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("TXT")
                    }

                    OutlinedButton(
                        onClick = { importTxtLauncher.launch(arrayOf("text/*")) }
                    ) {
                        Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.size(6.dp))
                        Text("Uvezi TXT")
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }

    if (showContactPicker) {
        AlertDialog(
            onDismissRequest = { showContactPicker = false },
            title = { Text("Odaberi primatelja iz imenika") },
            text = {
                if (contacts.isEmpty()) {
                    Text("Imenik je prazan. Dodajte adrese i brojeve na kartici Planer -> Adresar.")
                } else {
                    Column(
                        modifier = Modifier.verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        contacts.forEach { c ->
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        recipient = buildString {
                                            append(c.name)
                                            if (c.address.isNotBlank()) append(", ${c.address}")
                                        }
                                        showContactPicker = false
                                    }
                            ) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(c.name, style = MaterialTheme.typography.titleSmall)
                                    if (c.address.isNotBlank()) {
                                        Text(c.address, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showContactPicker = false }) { Text("Zatvori") }
            }
        )
    }
}
