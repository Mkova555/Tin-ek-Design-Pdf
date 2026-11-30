package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.VideoFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.DirectoryContact
import com.example.data.LexDefaults
import com.example.data.UiState
import com.example.ui.LexArhivViewModel
import com.example.ui.components.DatePickerField
import com.example.ui.components.LexEmptyState
import com.example.ui.components.SelectorDropdown
import com.example.ui.components.StatusPill
import com.example.ui.components.formatDateHr
import com.example.ui.components.formatFileSize
import com.example.ui.components.formatMonthYearHr
import com.example.ui.theme.BurnishedBrassContainer
import com.example.ui.theme.EmeraldContainer
import com.example.ui.theme.EmeraldResolved
import com.example.ui.theme.OxfordNavy

@Composable
fun ArchiveScreen(
    viewModel: LexArhivViewModel,
    archiveState: UiState<List<ArchiveItem>>,
    contactsState: UiState<List<DirectoryContact>>,
    initialTab: Int = 0,
    onOpenStudioForArchive: (ArchiveItem) -> Unit
) {
    var selectedTab by remember(initialTab) { mutableStateOf(initialTab) }
    var editingDopis by remember { mutableStateOf<ArchiveItem?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        SingleChoiceSegmentedButtonRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            SegmentedButton(
                selected = selectedTab == 0,
                onClick = { selectedTab = 0 },
                shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
                modifier = Modifier.testTag("tab_arhiv")
            ) {
                Text("Svi dokumenti")
            }
            SegmentedButton(
                selected = selectedTab == 1,
                onClick = { selectedTab = 1 },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                modifier = Modifier.testTag("tab_dopisi")
            ) {
                Text("Napiši dopis")
            }
        }

        if (selectedTab == 0) {
            ArchiveVaultTab(
                viewModel = viewModel,
                archiveState = archiveState,
                onEditDopis = { dopis ->
                    editingDopis = dopis
                    selectedTab = 1
                },
                onOpenStudioForArchive = onOpenStudioForArchive
            )
        } else {
            DopisComposerTab(
                viewModel = viewModel,
                contacts = (contactsState as? UiState.Success)?.data ?: emptyList(),
                editingItem = editingDopis,
                onClearEditing = { editingDopis = null }
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ArchiveVaultTab(
    viewModel: LexArhivViewModel,
    archiveState: UiState<List<ArchiveItem>>,
    onEditDopis: (ArchiveItem) -> Unit,
    onOpenStudioForArchive: (ArchiveItem) -> Unit
) {
    val context = LocalContext.current
    var searchQuery by remember { mutableStateOf("") }
    var selectedRubrika by remember { mutableStateOf("Sve") }
    var groupByMode by remember { mutableStateOf("DATUM") }
    var sortDescending by remember { mutableStateOf(true) }

    var pendingUploadUri by remember { mutableStateOf<Uri?>(null) }
    var metadataEditItem by remember { mutableStateOf<ArchiveItem?>(null) }

    val uploadLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            pendingUploadUri = uri
        }
    }

    val allItems = (archiveState as? UiState.Success)?.data ?: emptyList()
    val availableRubrike = remember(allItems) {
        (listOf("Sve") + LexDefaults.defaultRubrike + allItems.map { it.rubrika }).distinct()
    }

    val filteredItems = remember(allItems, searchQuery, selectedRubrika, sortDescending) {
        val base = allItems.filter { item ->
            val matchesRubrika = selectedRubrika == "Sve" || item.rubrika == selectedRubrika
            val q = searchQuery.trim()
            val matchesQuery = q.isEmpty() ||
                item.title.contains(q, ignoreCase = true) ||
                item.caseNumber.contains(q, ignoreCase = true) ||
                item.fileName.contains(q, ignoreCase = true) ||
                item.rubrika.contains(q, ignoreCase = true)
            matchesRubrika && matchesQuery
        }
        if (sortDescending) base.sortedByDescending { it.docDateEpochMs } else base.sortedBy { it.docDateEpochMs }
    }

    val groupedMap = remember(filteredItems, groupByMode) {
        if (groupByMode == "DATUM") {
            filteredItems.groupBy { formatMonthYearHr(it.docDateEpochMs) }
        } else {
            filteredItems.groupBy { it.rubrika.ifBlank { "Ostalo" } }
        }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { uploadLauncher.launch(arrayOf("*/*")) },
                containerColor = OxfordNavy,
                contentColor = Color.White,
                modifier = Modifier.testTag("upload_vault_fab")
            ) {
                Icon(Icons.Rounded.CloudUpload, contentDescription = "Uvezi datoteku")
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 760.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                        placeholder = { Text("Pretraži dokumente...") },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = { uploadLauncher.launch(arrayOf("*/*")) },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.testTag("archive_upload_btn")
                        ) {
                            Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Uvezi")
                        }
                        OutlinedButton(
                            onClick = {
                                groupByMode = if (groupByMode == "DATUM") "RUBRIKA" else "DATUM"
                            },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Rounded.Folder, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text(if (groupByMode == "DATUM") "Po datumu" else "Po rubrici")
                        }
                        IconButton(onClick = { sortDescending = !sortDescending }) {
                            Icon(
                                Icons.Rounded.SwapVert,
                                contentDescription = "Promijeni redoslijed"
                            )
                        }
                    }

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        availableRubrike.forEach { rub ->
                            FilterChip(
                                selected = selectedRubrika == rub,
                                onClick = { selectedRubrika = rub },
                                label = { Text(rub) }
                            )
                        }
                    }
                }
            }

            when (archiveState) {
                is UiState.Loading -> {
                    item {
                        Box(Modifier.padding(32.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                }
                is UiState.Error -> {
                    item { Text(archiveState.message, color = MaterialTheme.colorScheme.error) }
                }
                is UiState.Success -> {
                    if (filteredItems.isEmpty()) {
                        item {
                            LexEmptyState(
                                title = "Arhiva je prazna",
                                subtitle = "Dodajte dokumente, slike ili video zapise. Sve se šifrira i čuva isključivo na ovom uređaju.",
                                actionLabel = "Uvezi datoteku",
                                onAction = { uploadLauncher.launch(arrayOf("*/*")) }
                            )
                        }
                    } else {
                        groupedMap.forEach { (groupHeader, groupItems) ->
                            item(key = "header_$groupHeader") {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .widthIn(max = 760.dp)
                                        .padding(top = 4.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = groupHeader,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    Text(
                                        text = "${groupItems.size}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            items(groupItems, key = { it.id }) { item ->
                                SimpleArchiveCard(
                                    item = item,
                                    onDownload = { viewModel.downloadArchiveItem(item) },
                                    onEditInStudio = {
                                        if (item.resolvedType() == ArchiveItemType.DOPIS) {
                                            onEditDopis(item)
                                        } else {
                                            onOpenStudioForArchive(item)
                                        }
                                    },
                                    onToggleEncrypt = { viewModel.toggleItemEncryption(item) },
                                    onEditMetadata = { metadataEditItem = item },
                                    onDelete = { viewModel.deleteArchiveItem(item) }
                                )
                            }
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(72.dp)) }
        }
    }

    pendingUploadUri?.let { uri ->
        SimpleUploadDialog(
            onDismiss = { pendingUploadUri = null },
            onConfirm = { title, rubrika, dateMs, encrypt ->
                viewModel.uploadFileToVault(
                    context = context,
                    uri = uri,
                    title = title,
                    rubrika = rubrika,
                    docDateEpochMs = dateMs,
                    caseNumber = "",
                    notes = "",
                    encrypt = encrypt
                )
                pendingUploadUri = null
            }
        )
    }

    metadataEditItem?.let { item ->
        SimpleEditMetadataDialog(
            item = item,
            onDismiss = { metadataEditItem = null },
            onSave = { updated ->
                viewModel.updateArchiveMetadata(updated)
                metadataEditItem = null
            }
        )
    }
}

@Composable
private fun SimpleArchiveCard(
    item: ArchiveItem,
    onDownload: () -> Unit,
    onEditInStudio: () -> Unit,
    onToggleEncrypt: () -> Unit,
    onEditMetadata: () -> Unit,
    onDelete: () -> Unit
) {
    val type = item.resolvedType()
    val icon = when (type) {
        ArchiveItemType.IMAGE -> Icons.Rounded.Image
        ArchiveItemType.VIDEO -> Icons.Rounded.VideoFile
        ArchiveItemType.DOPIS -> Icons.Rounded.EditNote
        ArchiveItemType.DOCUMENT -> Icons.Rounded.Description
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .widthIn(max = 760.dp),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = type.labelHr,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(28.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.title,
                        style = MaterialTheme.typography.titleMedium,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${formatDateHr(item.docDateEpochMs)}  •  ${item.rubrika}  •  ${formatFileSize(item.sizeBytes)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                StatusPill(
                    text = if (item.encrypted) "Šifrirano" else "Otvoreno",
                    containerColor = if (item.encrypted) EmeraldContainer else BurnishedBrassContainer,
                    contentColor = if (item.encrypted) EmeraldResolved else Color(0xFF422C00)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onDownload) {
                        Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Preuzmi")
                    }
                    OutlinedButton(onClick = onEditInStudio) {
                        Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Uredi")
                    }
                }
                Row {
                    IconButton(onClick = onToggleEncrypt) {
                        Icon(
                            if (item.encrypted) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                            contentDescription = "Uključi/isključi enkripciju"
                        )
                    }
                    IconButton(onClick = onEditMetadata) {
                        Icon(Icons.Rounded.Edit, contentDescription = "Promijeni naziv ili rubriku")
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Obriši", tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}

@Composable
private fun SimpleUploadDialog(
    onDismiss: () -> Unit,
    onConfirm: (title: String, rubrika: String, dateMs: Long, encrypt: Boolean) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var rubrika by remember { mutableStateOf("Sudski spisi") }
    var dateMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var encrypt by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Spremi datoteku u arhiv") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv (ostavite prazno za ime datoteke)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                SelectorDropdown(
                    label = "Rubrika",
                    selected = rubrika,
                    options = LexDefaults.defaultRubrike,
                    onSelected = { rubrika = it }
                )
                DatePickerField(
                    label = "Datum",
                    dateEpochMs = dateMs,
                    onDateSelected = { dateMs = it }
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("AES-256 enkripcija", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = encrypt, onCheckedChange = { encrypt = it })
                }
            }
        },
        confirmButton = {
            Button(onClick = { onConfirm(title, rubrika, dateMs, encrypt) }) {
                Text("Spremi")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Odustani") }
        }
    )
}

@Composable
private fun SimpleEditMetadataDialog(
    item: ArchiveItem,
    onDismiss: () -> Unit,
    onSave: (ArchiveItem) -> Unit
) {
    var title by remember { mutableStateOf(item.title) }
    var rubrika by remember { mutableStateOf(item.rubrika) }
    var dateMs by remember { mutableLongStateOf(item.docDateEpochMs) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Uredi podatke") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                SelectorDropdown(
                    label = "Rubrika",
                    selected = rubrika,
                    options = (LexDefaults.defaultRubrike + rubrika).distinct(),
                    onSelected = { rubrika = it }
                )
                DatePickerField(
                    label = "Datum",
                    dateEpochMs = dateMs,
                    onDateSelected = { dateMs = it }
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (title.isNotBlank()) {
                        onSave(item.copy(title = title.trim(), rubrika = rubrika, docDateEpochMs = dateMs))
                    }
                },
                enabled = title.isNotBlank()
            ) {
                Text("Spremi")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Odustani") }
        }
    )
}
