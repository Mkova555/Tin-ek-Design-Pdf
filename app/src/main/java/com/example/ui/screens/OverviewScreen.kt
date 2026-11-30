package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.FolderSpecial
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.example.data.ArchiveItem
import com.example.data.DeadlineItem
import com.example.data.LexDefaults
import com.example.data.PlannerTask
import com.example.data.PriorityLevel
import com.example.data.ResolvedCase
import com.example.data.UiState
import com.example.media.DocumentPdfExporter
import com.example.ui.LexArhivViewModel
import com.example.ui.components.DatePickerField
import com.example.ui.components.LexEmptyState
import com.example.ui.components.SelectorDropdown
import com.example.ui.components.StatusPill
import com.example.ui.components.daysUntilEpoch
import com.example.ui.components.formatDateHr
import com.example.ui.theme.AmberContainer
import com.example.ui.theme.AmberWarning
import com.example.ui.theme.CrimsonContainer
import com.example.ui.theme.CrimsonUrgent
import com.example.ui.theme.EmeraldContainer
import com.example.ui.theme.EmeraldResolved
import com.example.ui.theme.OxfordNavy
import com.example.ui.theme.OxfordNavyLight

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OverviewScreen(
    viewModel: LexArhivViewModel,
    archiveState: UiState<List<ArchiveItem>>,
    deadlinesState: UiState<List<DeadlineItem>>,
    plannerState: UiState<List<PlannerTask>>,
    resolvedCasesState: UiState<List<ResolvedCase>>,
    onNavigateToArchive: () -> Unit,
    onNavigateToDopis: () -> Unit,
    onNavigateToPlanner: () -> Unit,
    onNavigateToStudio: () -> Unit,
    onNavigateToCases: () -> Unit
) {
    val context = LocalContext.current
    var deadlineFilter by remember { mutableStateOf("AKTIVNI") }
    var editingDeadline by remember { mutableStateOf<DeadlineItem?>(null) }
    var showDeadlineDialog by remember { mutableStateOf(false) }
    var pendingQuickUploadUri by remember { mutableStateOf<Uri?>(null) }

    val quickUploadLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            pendingQuickUploadUri = uri
        }
    }

    val archiveCount = (archiveState as? UiState.Success)?.data?.size ?: 0
    val deadlinesList = (deadlinesState as? UiState.Success)?.data ?: emptyList()
    val activeDeadlines = deadlinesList.count { !it.completed }
    val tasksCount = (plannerState as? UiState.Success)?.data?.count { !it.completed } ?: 0
    val resolvedCount = (resolvedCasesState as? UiState.Success)?.data?.size ?: 0

    val filteredDeadlines = remember(deadlinesList, deadlineFilter) {
        val sorted = deadlinesList.sortedBy { it.dueDateEpochMs }
        when (deadlineFilter) {
            "ZAVRSENI" -> sorted.filter { it.completed }
            "SVI" -> sorted
            else -> sorted.filter { !it.completed }
        }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    editingDeadline = null
                    showDeadlineDialog = true
                },
                containerColor = OxfordNavy,
                contentColor = Color.White,
                modifier = Modifier.testTag("add_deadline_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Dodaj novi rok")
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Simple Welcome Banner
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 760.dp),
                    shape = RoundedCornerShape(20.dp),
                    elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Brush.linearGradient(listOf(OxfordNavy, OxfordNavyLight)))
                            .padding(18.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "Moja privatna arhiva",
                                style = MaterialTheme.typography.headlineMedium,
                                color = Color.White
                            )
                            Text(
                                text = "Sve ostaje samo na ovom uređaju, šifrirano i dostupno bez interneta.",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFFE2E8F0)
                            )
                        }
                    }
                }
            }

            // Clear Big Shortcut Grid so everything is 1 tap away
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 760.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "Brzi izbornik",
                        style = MaterialTheme.typography.titleLarge
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        BigShortcutCard(
                            icon = Icons.Rounded.CloudUpload,
                            title = "Uvezi datoteku",
                            subtitle = "Upload i enkripcija",
                            onClick = { quickUploadLauncher.launch(arrayOf("*/*")) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("quick_upload_button")
                        )
                        BigShortcutCard(
                            icon = Icons.Rounded.EditNote,
                            title = "Napiši dopis",
                            subtitle = "Predlošci i PDF",
                            onClick = onNavigateToDopis,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("quick_dopis_button")
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        BigShortcutCard(
                            icon = Icons.Rounded.FolderSpecial,
                            title = "Moji dokumenti",
                            subtitle = "Arhiv ($archiveCount)",
                            onClick = onNavigateToArchive,
                            modifier = Modifier.weight(1f)
                        )
                        BigShortcutCard(
                            icon = Icons.Rounded.VideoLibrary,
                            title = "Uredi medije",
                            subtitle = "Slike, dok., video",
                            onClick = onNavigateToStudio,
                            modifier = Modifier
                                .weight(1f)
                                .testTag("quick_studio_button")
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        BigShortcutCard(
                            icon = Icons.Rounded.Contacts,
                            title = "Planer i adresar",
                            subtitle = "Zadaci ($tasksCount) i brojevi",
                            onClick = onNavigateToPlanner,
                            modifier = Modifier.weight(1f)
                        )
                        BigShortcutCard(
                            icon = Icons.Rounded.AccountBalance,
                            title = "Riješeni sporovi",
                            subtitle = "Baza tužbi ($resolvedCount)",
                            onClick = onNavigateToCases,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            // Deadlines Section Header
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 760.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Moji rokovi ($activeDeadlines)",
                            style = MaterialTheme.typography.titleLarge
                        )
                        TextButton(onClick = {
                            val bytes = DocumentPdfExporter.generateDeadlinesReportPdf(deadlinesList)
                            viewModel.requestDownload("Moji_Rokovi.pdf", "application/pdf", bytes)
                        }) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(4.dp))
                            Text("Preuzmi PDF")
                        }
                    }

                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            "AKTIVNI" to "Aktivni ($activeDeadlines)",
                            "ZAVRSENI" to "Završeni",
                            "SVI" to "Svi"
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = deadlineFilter == key,
                                onClick = { deadlineFilter = key },
                                label = { Text(label) }
                            )
                        }
                    }
                }
            }

            when (deadlinesState) {
                is UiState.Loading -> {
                    item {
                        Box(Modifier.padding(24.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                }
                is UiState.Error -> {
                    item { Text(deadlinesState.message, color = MaterialTheme.colorScheme.error) }
                }
                is UiState.Success -> {
                    if (filteredDeadlines.isEmpty()) {
                        item {
                            LexEmptyState(
                                title = "Nema aktivnih rokova",
                                subtitle = "Dodajte važan datum ili rok pritiskom na gumb + dolje desno.",
                                actionLabel = "Dodaj rok",
                                onAction = {
                                    editingDeadline = null
                                    showDeadlineDialog = true
                                }
                            )
                        }
                    } else {
                        items(filteredDeadlines, key = { it.id }) { deadline ->
                            SimpleDeadlineCard(
                                item = deadline,
                                onToggle = { viewModel.toggleDeadline(deadline) },
                                onEdit = {
                                    editingDeadline = deadline
                                    showDeadlineDialog = true
                                },
                                onDelete = { viewModel.deleteDeadline(deadline.id) }
                            )
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(72.dp)) }
        }
    }

    if (showDeadlineDialog) {
        SimpleDeadlineDialog(
            initial = editingDeadline,
            onDismiss = { showDeadlineDialog = false },
            onSave = {
                viewModel.saveDeadline(it)
                showDeadlineDialog = false
            }
        )
    }

    pendingQuickUploadUri?.let { uri ->
        QuickUploadSaveDialog(
            onDismiss = { pendingQuickUploadUri = null },
            onSave = { title, rubrika, encrypt ->
                viewModel.uploadFileToVault(
                    context = context,
                    uri = uri,
                    title = title,
                    rubrika = rubrika,
                    docDateEpochMs = System.currentTimeMillis(),
                    caseNumber = "",
                    notes = "",
                    encrypt = encrypt
                )
                pendingQuickUploadUri = null
            }
        )
    }
}

@Composable
private fun BigShortcutCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.size(42.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold)
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun SimpleDeadlineCard(
    item: DeadlineItem,
    onToggle: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val days = daysUntilEpoch(item.dueDateEpochMs)
    val (countdownText, badgeBg, badgeFg) = when {
        item.completed -> Triple("Završeno", EmeraldContainer, EmeraldResolved)
        days < 0 -> Triple("Isteklo (${-days} d.)", CrimsonContainer, CrimsonUrgent)
        days == 0L -> Triple("DANAS!", CrimsonContainer, CrimsonUrgent)
        days <= 3 -> Triple("Za $days d.", AmberContainer, AmberWarning)
        else -> Triple("Za $days d.", MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .widthIn(max = 760.dp),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onToggle) {
                Icon(
                    imageVector = if (item.completed) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked,
                    contentDescription = "Označi rok",
                    tint = if (item.completed) EmeraldResolved else MaterialTheme.colorScheme.primary
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = item.title,
                    style = MaterialTheme.typography.titleMedium.copy(
                        textDecoration = if (item.completed) TextDecoration.LineThrough else TextDecoration.None
                    )
                )
                Text(
                    text = buildString {
                        append(formatDateHr(item.dueDateEpochMs))
                        if (item.caseNumber.isNotBlank()) append("  •  ${item.caseNumber}")
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            StatusPill(text = countdownText, containerColor = badgeBg, contentColor = badgeFg)
            IconButton(onClick = onEdit) {
                Icon(Icons.Rounded.Edit, contentDescription = "Uredi rok")
            }
            IconButton(onClick = onDelete) {
                Icon(Icons.Rounded.Delete, contentDescription = "Obriši rok", tint = MaterialTheme.colorScheme.error)
            }
        }
    }
}

@Composable
private fun SimpleDeadlineDialog(
    initial: DeadlineItem?,
    onDismiss: () -> Unit,
    onSave: (DeadlineItem) -> Unit
) {
    var title by remember { mutableStateOf(initial?.title ?: "") }
    var caseNumber by remember { mutableStateOf(initial?.caseNumber ?: "") }
    var dueDateMs by remember { mutableLongStateOf(initial?.dueDateEpochMs ?: (System.currentTimeMillis() + 7L * 86400000L)) }
    var notes by remember { mutableStateOf(initial?.notes ?: "") }
    var completed by remember { mutableStateOf(initial?.completed ?: false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Novi rok" else "Uredi rok") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv roka *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                DatePickerField(
                    label = "Datum roka",
                    dateEpochMs = dueDateMs,
                    onDateSelected = { dueDateMs = it }
                )
                OutlinedTextField(
                    value = caseNumber,
                    onValueChange = { caseNumber = it },
                    label = { Text("Broj spisa / sud (neobavezno)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Kratka napomena") },
                    maxLines = 2,
                    modifier = Modifier.fillMaxWidth()
                )
                if (initial != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = completed, onCheckedChange = { completed = it })
                        Text("Rok je izvršen")
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        (initial ?: DeadlineItem()).copy(
                            title = title.trim(),
                            caseNumber = caseNumber.trim(),
                            dueDateEpochMs = dueDateMs,
                            priority = PriorityLevel.HIGH.name,
                            completed = completed,
                            notes = notes.trim()
                        )
                    )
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

@Composable
private fun QuickUploadSaveDialog(
    onDismiss: () -> Unit,
    onSave: (title: String, rubrika: String, encrypt: Boolean) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var rubrika by remember { mutableStateOf("Sudski spisi") }
    var encrypt by remember { mutableStateOf(true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Spremi u privatni arhiv") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv (ostavite prazno za naziv datoteke)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                SelectorDropdown(
                    label = "Rubrika",
                    selected = rubrika,
                    options = LexDefaults.defaultRubrike,
                    onSelected = { rubrika = it }
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Šifriraj datoteku (AES-256)", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = encrypt, onCheckedChange = { encrypt = it })
                }
            }
        },
        confirmButton = {
            Button(onClick = { onSave(title, rubrika, encrypt) }) {
                Text("Spremi")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Odustani") }
        }
    )
}
