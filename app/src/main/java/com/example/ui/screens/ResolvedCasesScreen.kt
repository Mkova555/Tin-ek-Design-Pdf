package com.example.ui.screens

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Search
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.CaseOutcome
import com.example.data.LexDefaults
import com.example.data.ResolvedCase
import com.example.data.UiState
import com.example.media.DocumentPdfExporter
import com.example.ui.LexArhivViewModel
import com.example.ui.components.DatePickerField
import com.example.ui.components.LexEmptyState
import com.example.ui.components.SelectorDropdown
import com.example.ui.components.StatusPill
import com.example.ui.components.formatDateHr
import com.example.ui.theme.BurnishedBrassContainer
import com.example.ui.theme.EmeraldContainer
import com.example.ui.theme.EmeraldResolved
import com.example.ui.theme.OxfordNavy

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ResolvedCasesScreen(
    viewModel: LexArhivViewModel,
    resolvedCasesState: UiState<List<ResolvedCase>>,
    onCreateDopisFromCase: (subject: String, body: String) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedType by remember { mutableStateOf("Svi") }
    var editingCase by remember { mutableStateOf<ResolvedCase?>(null) }
    var showDialog by remember { mutableStateOf(false) }

    val cases = (resolvedCasesState as? UiState.Success)?.data ?: emptyList()
    val filtered = remember(cases, searchQuery, selectedType) {
        cases.filter { c ->
            val matchesType = selectedType == "Svi" || c.disputeType == selectedType
            val q = searchQuery.trim()
            val matchesQ = q.isEmpty() ||
                c.title.contains(q, ignoreCase = true) ||
                c.caseNumber.contains(q, ignoreCase = true) ||
                c.court.contains(q, ignoreCase = true) ||
                c.legalSummary.contains(q, ignoreCase = true)
            matchesType && matchesQ
        }.sortedByDescending { it.resolvedDateEpochMs }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    editingCase = null
                    showDialog = true
                },
                containerColor = OxfordNavy,
                contentColor = Color.White,
                modifier = Modifier.testTag("add_resolved_case_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Dodaj riješeni spor")
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 720.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "Baza uspješno riješenih sporova i tužbi",
                        style = MaterialTheme.typography.headlineSmall
                    )
                    Text(
                        text = "Arhiva pravomoćnih presuda, nagodbi i uspješnih pravnih argumenata spremnih za preuzimanje ili izradu novih dopisa.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                        placeholder = { Text("Pretraži broj predmeta, sud, pravnu osnovu...") },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        (listOf("Svi") + LexDefaults.disputeTypes).forEach { dt ->
                            FilterChip(
                                selected = selectedType == dt,
                                onClick = { selectedType = dt },
                                label = { Text(dt) }
                            )
                        }
                    }
                }
            }

            when (resolvedCasesState) {
                is UiState.Loading -> {
                    item {
                        Box(Modifier.padding(32.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                }
                is UiState.Error -> {
                    item { Text(resolvedCasesState.message, color = MaterialTheme.colorScheme.error) }
                }
                is UiState.Success -> {
                    if (filtered.isEmpty()) {
                        item {
                            LexEmptyState(
                                title = "Baza riješenih sporova je prazna",
                                subtitle = "Spremite uspješno okončane sporove i tužbe s brojem predmeta, sudom, ishodom i obrazloženjem kao trajni presedan.",
                                actionLabel = "Dodaj riješeni spor",
                                onAction = {
                                    editingCase = null
                                    showDialog = true
                                }
                            )
                        }
                    } else {
                        items(filtered, key = { it.id }) { item ->
                            ResolvedCaseCard(
                                item = item,
                                onDownloadPdf = {
                                    val pdf = DocumentPdfExporter.generateResolvedCasePdf(item)
                                    viewModel.requestDownload(
                                        fileName = "Spor_${item.caseNumber.replace("/", "_")}.pdf",
                                        mimeType = "application/pdf",
                                        bytes = pdf
                                    )
                                },
                                onDraftDopis = {
                                    onCreateDopisFromCase(
                                        "Poziv na praksu u predmetu ${item.caseNumber} – ${item.title}",
                                        "Nastavno na uspješno riješen predmet br. ${item.caseNumber} pred ${item.court} (ishod: ${item.resolvedOutcome().labelHr}):\n\n${item.legalSummary}"
                                    )
                                },
                                onEdit = {
                                    editingCase = item
                                    showDialog = true
                                },
                                onDelete = { viewModel.deleteResolvedCase(item.id) }
                            )
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(72.dp)) }
        }
    }

    if (showDialog) {
        ResolvedCaseEditorDialog(
            initial = editingCase,
            onDismiss = { showDialog = false },
            onSave = {
                viewModel.saveResolvedCase(it)
                showDialog = false
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ResolvedCaseCard(
    item: ResolvedCase,
    onDownloadPdf: () -> Unit,
    onDraftDopis: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .widthIn(max = 720.dp),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Rounded.AccountBalance,
                    contentDescription = null,
                    tint = EmeraldResolved,
                    modifier = Modifier.size(28.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.title,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold)
                    )
                    Text(
                        text = "${item.caseNumber}  •  ${formatDateHr(item.resolvedDateEpochMs)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                StatusPill(
                    text = item.resolvedOutcome().labelHr,
                    containerColor = EmeraldContainer,
                    contentColor = EmeraldResolved
                )
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StatusPill(
                    text = item.disputeType,
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                )
                StatusPill(
                    text = item.court,
                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                    contentColor = MaterialTheme.colorScheme.onSurfaceVariant
                )
                if (item.awardedAmount.isNotBlank()) {
                    StatusPill(
                        text = "Vrijednost: ${item.awardedAmount}",
                        containerColor = BurnishedBrassContainer,
                        contentColor = Color(0xFF422C00)
                    )
                }
            }

            if (item.opposingParty.isNotBlank()) {
                Text(
                    text = "Protustranka: ${item.opposingParty}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (item.legalSummary.isNotBlank()) {
                Text(
                    text = item.legalSummary,
                    style = MaterialTheme.typography.bodyMedium
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row {
                    IconButton(onClick = onDownloadPdf) {
                        Icon(Icons.Rounded.Download, contentDescription = "Preuzmi sažetak spora (PDF)")
                    }
                    IconButton(onClick = onDraftDopis) {
                        Icon(Icons.Rounded.EditNote, contentDescription = "Izradi dopis na temelju spora")
                    }
                }
                Row {
                    IconButton(onClick = onEdit) {
                        Icon(Icons.Rounded.Edit, contentDescription = "Uredi predmet")
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Obriši predmet", tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}

@Composable
private fun ResolvedCaseEditorDialog(
    initial: ResolvedCase?,
    onDismiss: () -> Unit,
    onSave: (ResolvedCase) -> Unit
) {
    var title by remember { mutableStateOf(initial?.title ?: "") }
    var caseNumber by remember { mutableStateOf(initial?.caseNumber ?: "") }
    var disputeType by remember { mutableStateOf(initial?.disputeType ?: LexDefaults.disputeTypes.first()) }
    var court by remember { mutableStateOf(initial?.court ?: "") }
    var opposingParty by remember { mutableStateOf(initial?.opposingParty ?: "") }
    var outcome by remember { mutableStateOf(initial?.resolvedOutcome() ?: CaseOutcome.USPJESNO_RIJESENO) }
    var awardedAmount by remember { mutableStateOf(initial?.awardedAmount ?: "") }
    var resolvedDateMs by remember { mutableLongStateOf(initial?.resolvedDateEpochMs ?: System.currentTimeMillis()) }
    var legalSummary by remember { mutableStateOf(initial?.legalSummary ?: "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Novi riješeni spor / tužba" else "Uredi riješeni spor") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv predmeta / tužbe *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = caseNumber,
                    onValueChange = { caseNumber = it },
                    label = { Text("Broj predmeta (npr. P-120/2025)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = court,
                    onValueChange = { court = it },
                    label = { Text("Sud / Nadležno tijelo") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                SelectorDropdown(
                    label = "Vrsta spora",
                    selected = disputeType,
                    options = LexDefaults.disputeTypes,
                    onSelected = { disputeType = it }
                )
                SelectorDropdown(
                    label = "Ishod",
                    selected = outcome.labelHr,
                    options = CaseOutcome.entries.map { it.labelHr },
                    onSelected = { label ->
                        outcome = CaseOutcome.entries.first { it.labelHr == label }
                    }
                )
                DatePickerField(
                    label = "Datum rješenja",
                    dateEpochMs = resolvedDateMs,
                    onDateSelected = { resolvedDateMs = it }
                )
                OutlinedTextField(
                    value = opposingParty,
                    onValueChange = { opposingParty = it },
                    label = { Text("Protustranka / Stranka") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = awardedAmount,
                    onValueChange = { awardedAmount = it },
                    label = { Text("Dosuđeni iznos / Vrijednost spora") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = legalSummary,
                    onValueChange = { legalSummary = it },
                    label = { Text("Pravni argumenti, članci zakona i sažetak") },
                    minLines = 4,
                    maxLines = 8,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        (initial ?: ResolvedCase()).copy(
                            title = title.trim(),
                            caseNumber = caseNumber.trim(),
                            disputeType = disputeType,
                            court = court.trim(),
                            opposingParty = opposingParty.trim(),
                            outcome = outcome.name,
                            awardedAmount = awardedAmount.trim(),
                            resolvedDateEpochMs = resolvedDateMs,
                            legalSummary = legalSummary.trim(),
                            rubrika = "Riješeni sporovi"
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
