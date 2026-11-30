package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CheckBox
import androidx.compose.material.icons.rounded.CheckBoxOutlineBlank
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.example.data.CheckStep
import com.example.data.ContactCategory
import com.example.data.DirectoryContact
import com.example.data.LexDefaults
import com.example.data.PlannerTask
import com.example.data.PriorityLevel
import com.example.data.UiState
import com.example.media.DocumentPdfExporter
import com.example.ui.LexArhivViewModel
import com.example.ui.components.DatePickerField
import com.example.ui.components.LexEmptyState
import com.example.ui.components.PriorityBadge
import com.example.ui.components.SelectorDropdown
import com.example.ui.components.StatusPill
import com.example.ui.components.formatDateHr
import com.example.ui.theme.EmeraldContainer
import com.example.ui.theme.EmeraldResolved
import com.example.ui.theme.OxfordNavy
import kotlinx.coroutines.launch

@Composable
fun PlannerScreen(
    viewModel: LexArhivViewModel,
    plannerState: UiState<List<PlannerTask>>,
    contactsState: UiState<List<DirectoryContact>>
) {
    var selectedTab by remember { mutableStateOf(0) } // 0 = Zadaci i provjeravanja, 1 = Adresar i brojevi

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
                modifier = Modifier.testTag("tab_planner_tasks")
            ) {
                Text("Zadaci i provjere")
            }
            SegmentedButton(
                selected = selectedTab == 1,
                onClick = { selectedTab = 1 },
                shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
                modifier = Modifier.testTag("tab_planner_contacts")
            ) {
                Text("Adresar i brojevi")
            }
        }

        if (selectedTab == 0) {
            TasksPlannerTab(viewModel = viewModel, plannerState = plannerState)
        } else {
            ContactsDirectoryTab(viewModel = viewModel, contactsState = contactsState)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TasksPlannerTab(
    viewModel: LexArhivViewModel,
    plannerState: UiState<List<PlannerTask>>
) {
    var filterMode by remember { mutableStateOf("U_TIJEKU") }
    var editingTask by remember { mutableStateOf<PlannerTask?>(null) }
    var showTaskDialog by remember { mutableStateOf(false) }

    val tasks = (plannerState as? UiState.Success)?.data ?: emptyList()
    val filtered = remember(tasks, filterMode) {
        val sorted = tasks.sortedBy { it.dueDateEpochMs }
        when (filterMode) {
            "ZAVRSENO" -> sorted.filter { it.completed }
            "SVI" -> sorted
            else -> sorted.filter { !it.completed }
        }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    editingTask = null
                    showTaskDialog = true
                },
                containerColor = OxfordNavy,
                contentColor = Color.White,
                modifier = Modifier.testTag("add_task_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Novi zadatak")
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
                        .widthIn(max = 720.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Planer zadataka i provjeravanja", style = MaterialTheme.typography.titleLarge)
                        TextButton(onClick = {
                            val pdf = DocumentPdfExporter.generatePlannerReportPdf(tasks)
                            viewModel.requestDownload("LexArhiv_Planer.pdf", "application/pdf", pdf)
                        }) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(4.dp))
                            Text("PDF")
                        }
                    }

                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            "U_TIJEKU" to "U tijeku (${tasks.count { !it.completed }})",
                            "ZAVRSENO" to "Provjereno (${tasks.count { it.completed }})",
                            "SVI" to "Svi (${tasks.size})"
                        ).forEach { (key, label) ->
                            FilterChip(
                                selected = filterMode == key,
                                onClick = { filterMode = key },
                                label = { Text(label) }
                            )
                        }
                    }
                }
            }

            when (plannerState) {
                is UiState.Loading -> {
                    item {
                        Box(Modifier.padding(32.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                }
                is UiState.Error -> {
                    item { Text(plannerState.message, color = MaterialTheme.colorScheme.error) }
                }
                is UiState.Success -> {
                    if (filtered.isEmpty()) {
                        item {
                            LexEmptyState(
                                title = "Nema zadataka u planeru",
                                subtitle = "Dodajte zadatke s kontrolnim točkama za provjeravanje spisa, uplata, dostavnica i ročišta.",
                                actionLabel = "Dodaj zadatak",
                                onAction = {
                                    editingTask = null
                                    showTaskDialog = true
                                }
                            )
                        }
                    } else {
                        items(filtered, key = { it.id }) { task ->
                            PlannerTaskCard(
                                task = task,
                                onToggleComplete = { viewModel.togglePlannerTaskCompleted(task) },
                                onToggleCheck = { idx -> viewModel.togglePlannerCheck(task, idx) },
                                onEdit = {
                                    editingTask = task
                                    showTaskDialog = true
                                },
                                onDelete = { viewModel.deletePlannerTask(task.id) }
                            )
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(72.dp)) }
        }
    }

    if (showTaskDialog) {
        PlannerTaskEditorDialog(
            initial = editingTask,
            onDismiss = { showTaskDialog = false },
            onSave = { task ->
                viewModel.savePlannerTask(task)
                showTaskDialog = false
            }
        )
    }
}

@Composable
private fun PlannerTaskCard(
    task: PlannerTask,
    onToggleComplete: () -> Unit,
    onToggleCheck: (Int) -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val parsedChecks = remember(task.checks) { task.parsedChecks() }
    val doneCount = parsedChecks.count { it.done }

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
                verticalAlignment = Alignment.CenterVertically
            ) {
                Checkbox(checked = task.completed, onCheckedChange = { onToggleComplete() })
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = task.title,
                        style = MaterialTheme.typography.titleMedium.copy(
                            textDecoration = if (task.completed) TextDecoration.LineThrough else TextDecoration.None
                        )
                    )
                    Text(
                        text = "Rok: ${formatDateHr(task.dueDateEpochMs)}  •  ${task.rubrika}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                PriorityBadge(task.resolvedPriority())
            }

            if (task.description.isNotBlank()) {
                Text(
                    text = task.description,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (parsedChecks.isNotEmpty()) {
                HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Provjeravanja ($doneCount/${parsedChecks.size})",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                LinearProgressIndicator(
                    progress = { doneCount.toFloat() / parsedChecks.size.toFloat() },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                )
                parsedChecks.forEachIndexed { index, step ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onToggleCheck(index) }
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = if (step.done) Icons.Rounded.CheckBox else Icons.Rounded.CheckBoxOutlineBlank,
                            contentDescription = "Stavka provjere",
                            tint = if (step.done) EmeraldResolved else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = step.text,
                            style = MaterialTheme.typography.bodyMedium.copy(
                                textDecoration = if (step.done) TextDecoration.LineThrough else TextDecoration.None
                            ),
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End
            ) {
                IconButton(onClick = onEdit) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Uredi zadatak")
                }
                IconButton(onClick = onDelete) {
                    Icon(
                        Icons.Rounded.Delete,
                        contentDescription = "Obriši zadatak",
                        tint = MaterialTheme.colorScheme.error
                    )
                }
            }
        }
    }
}

@Composable
private fun PlannerTaskEditorDialog(
    initial: PlannerTask?,
    onDismiss: () -> Unit,
    onSave: (PlannerTask) -> Unit
) {
    var title by remember { mutableStateOf(initial?.title ?: "") }
    var description by remember { mutableStateOf(initial?.description ?: "") }
    var rubrika by remember { mutableStateOf(initial?.rubrika ?: "Planer") }
    var priority by remember { mutableStateOf(initial?.resolvedPriority() ?: PriorityLevel.MEDIUM) }
    var dueDateMs by remember { mutableLongStateOf(initial?.dueDateEpochMs ?: (System.currentTimeMillis() + 3L * 86400000L)) }
    val checkSteps = remember {
        mutableStateListOf<CheckStep>().apply {
            if (initial != null) addAll(initial.parsedChecks())
        }
    }
    var newCheckText by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Novi zadatak i provjere" else "Uredi zadatak") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Naziv zadatka *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Opis / upute") },
                    maxLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
                DatePickerField(
                    label = "Planirani datum",
                    dateEpochMs = dueDateMs,
                    onDateSelected = { dueDateMs = it }
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SelectorDropdown(
                        label = "Rubrika",
                        selected = rubrika,
                        options = listOf("Planer") + LexDefaults.defaultRubrike,
                        onSelected = { rubrika = it },
                        modifier = Modifier.weight(1f)
                    )
                    SelectorDropdown(
                        label = "Prioritet",
                        selected = priority.labelHr,
                        options = PriorityLevel.entries.map { it.labelHr },
                        onSelected = { label ->
                            priority = PriorityLevel.entries.first { it.labelHr == label }
                        },
                        modifier = Modifier.weight(1f)
                    )
                }

                Text("Kontrolne točke provjeravanja (${checkSteps.size}/20)", style = MaterialTheme.typography.titleSmall)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newCheckText,
                        onValueChange = { newCheckText = it },
                        label = { Text("Dodaj stavku provjere") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            val clean = newCheckText.trim()
                            if (clean.isNotEmpty() && checkSteps.size < 20) {
                                checkSteps.add(CheckStep(clean, false))
                                newCheckText = ""
                            }
                        },
                        enabled = newCheckText.isNotBlank() && checkSteps.size < 20
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = "Dodaj provjeru")
                    }
                }
                checkSteps.forEachIndexed { idx, step ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Checkbox(
                            checked = step.done,
                            onCheckedChange = { checkSteps[idx] = step.copy(done = it) }
                        )
                        Text(step.text, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                        IconButton(onClick = { checkSteps.removeAt(idx) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Ukloni stavku")
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val encoded = checkSteps.map { it.encode() }
                    val completed = checkSteps.isNotEmpty() && checkSteps.all { it.done }
                    onSave(
                        (initial ?: PlannerTask()).copy(
                            title = title.trim(),
                            description = description.trim(),
                            rubrika = rubrika,
                            priority = priority.name,
                            dueDateEpochMs = dueDateMs,
                            completed = initial?.completed ?: completed,
                            checks = encoded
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ContactsDirectoryTab(
    viewModel: LexArhivViewModel,
    contactsState: UiState<List<DirectoryContact>>
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf<ContactCategory?>(null) }
    var editingContact by remember { mutableStateOf<DirectoryContact?>(null) }
    var showDialog by remember { mutableStateOf(false) }

    val importCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching { DocumentPdfExporter.readFromUri(context, uri) }
                    .onSuccess { imported ->
                        val lines = imported.bytes.toString(Charsets.UTF_8).lines().filter { it.isNotBlank() }
                        var count = 0
                        lines.drop(if (lines.firstOrNull()?.contains("Naziv", ignoreCase = true) == true) 1 else 0)
                            .forEach { line ->
                                val cols = line.split(";", ",").map { it.trim().trim('"') }
                                if (cols.isNotEmpty() && cols[0].isNotBlank()) {
                                    viewModel.saveContact(
                                        DirectoryContact(
                                            name = cols[0],
                                            category = ContactCategory.fromRaw(cols.getOrElse(1) { "OSTALO" }).name,
                                            address = cols.getOrElse(2) { "" },
                                            phone = cols.getOrElse(3) { "" },
                                            email = cols.getOrElse(4) { "" },
                                            referenceNumber = cols.getOrElse(5) { "" }
                                        )
                                    )
                                    count++
                                }
                            }
                        viewModel.notify("Uvezeno kontakata: $count")
                    }
                    .onFailure { viewModel.notify("Greška pri uvozu CSV: ${it.localizedMessage}") }
            }
        }
    }

    val contacts = (contactsState as? UiState.Success)?.data ?: emptyList()
    val filtered = remember(contacts, searchQuery, selectedCategory) {
        contacts.filter { c ->
            val matchesCat = selectedCategory == null || c.resolvedCategory() == selectedCategory
            val q = searchQuery.trim()
            val matchesQ = q.isEmpty() ||
                c.name.contains(q, ignoreCase = true) ||
                c.address.contains(q, ignoreCase = true) ||
                c.phone.contains(q, ignoreCase = true) ||
                c.referenceNumber.contains(q, ignoreCase = true)
            matchesCat && matchesQ
        }.sortedBy { it.name }
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    editingContact = null
                    showDialog = true
                },
                containerColor = OxfordNavy,
                contentColor = Color.White,
                modifier = Modifier.testTag("add_contact_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Dodaj adresu i broj")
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
                        .widthIn(max = 720.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                        placeholder = { Text("Pretraži adrese, brojeve telefona, OIB...") },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            val pdf = DocumentPdfExporter.generateContactsReportPdf(contacts)
                            viewModel.requestDownload("LexArhiv_Adresar.pdf", "application/pdf", pdf)
                        }) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Preuzmi PDF")
                        }
                        OutlinedButton(onClick = {
                            val csv = buildString {
                                appendLine("Naziv;Kategorija;Adresa;Telefon;Email;OIB")
                                contacts.forEach { c ->
                                    appendLine("${c.name};${c.category};${c.address};${c.phone};${c.email};${c.referenceNumber}")
                                }
                            }
                            viewModel.requestDownload("LexArhiv_Adresar.csv", "text/csv", csv.toByteArray(Charsets.UTF_8))
                        }) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("CSV")
                        }
                        OutlinedButton(onClick = { importCsvLauncher.launch(arrayOf("text/*")) }) {
                            Icon(Icons.Rounded.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.size(6.dp))
                            Text("Uvezi")
                        }
                    }

                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = selectedCategory == null,
                            onClick = { selectedCategory = null },
                            label = { Text("Svi") }
                        )
                        ContactCategory.entries.forEach { cat ->
                            FilterChip(
                                selected = selectedCategory == cat,
                                onClick = { selectedCategory = cat },
                                label = { Text(cat.labelHr) }
                            )
                        }
                    }
                }
            }

            when (contactsState) {
                is UiState.Loading -> {
                    item {
                        Box(Modifier.padding(32.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator()
                        }
                    }
                }
                is UiState.Error -> {
                    item { Text(contactsState.message, color = MaterialTheme.colorScheme.error) }
                }
                is UiState.Success -> {
                    if (filtered.isEmpty()) {
                        item {
                            LexEmptyState(
                                title = "Adresar i brojevi su prazni",
                                subtitle = "Spremite adrese sudova, stranaka, odvjetnika i institucija uz brojeve telefona, OIB-e i brzi poziv jednim dodirom.",
                                actionLabel = "Dodaj kontakt",
                                onAction = {
                                    editingContact = null
                                    showDialog = true
                                }
                            )
                        }
                    } else {
                        items(filtered, key = { it.id }) { contact ->
                            ContactCard(
                                contact = contact,
                                onCall = {
                                    if (contact.phone.isNotBlank()) {
                                        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${contact.phone}"))
                                        context.startActivity(intent)
                                    }
                                },
                                onMap = {
                                    if (contact.address.isNotBlank()) {
                                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=${Uri.encode(contact.address)}"))
                                        runCatching { context.startActivity(intent) }
                                    }
                                },
                                onCopy = {
                                    val info = listOf(contact.name, contact.address, contact.phone, contact.email)
                                        .filter { it.isNotBlank() }
                                        .joinToString("\n")
                                    clipboard.setText(AnnotatedString(info))
                                    viewModel.notify("Podaci kopirani u međuspremnik.")
                                },
                                onEdit = {
                                    editingContact = contact
                                    showDialog = true
                                },
                                onDelete = { viewModel.deleteContact(contact.id) }
                            )
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(72.dp)) }
        }
    }

    if (showDialog) {
        ContactEditorDialog(
            initial = editingContact,
            onDismiss = { showDialog = false },
            onSave = {
                viewModel.saveContact(it)
                showDialog = false
            }
        )
    }
}

@Composable
private fun ContactCard(
    contact: DirectoryContact,
    onCall: () -> Unit,
    onMap: () -> Unit,
    onCopy: () -> Unit,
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
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = contact.name,
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    modifier = Modifier.weight(1f)
                )
                StatusPill(
                    text = contact.resolvedCategory().labelHr,
                    containerColor = EmeraldContainer,
                    contentColor = EmeraldResolved
                )
            }
            if (contact.address.isNotBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.LocationOn, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                    Text(contact.address, style = MaterialTheme.typography.bodySmall)
                }
            }
            if (contact.phone.isNotBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.Call, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                    Text(contact.phone, style = MaterialTheme.typography.labelMedium)
                }
            }
            if (contact.email.isNotBlank()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.Email, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                    Text(contact.email, style = MaterialTheme.typography.bodySmall)
                }
            }
            if (contact.referenceNumber.isNotBlank()) {
                Text("OIB / Broj: ${contact.referenceNumber}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (contact.notes.isNotBlank()) {
                Text(contact.notes, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row {
                    if (contact.phone.isNotBlank()) {
                        IconButton(onClick = onCall) {
                            Icon(Icons.Rounded.Call, contentDescription = "Nazovi", tint = EmeraldResolved)
                        }
                    }
                    if (contact.address.isNotBlank()) {
                        IconButton(onClick = onMap) {
                            Icon(Icons.Rounded.LocationOn, contentDescription = "Prikaži na karti")
                        }
                    }
                    IconButton(onClick = onCopy) {
                        Icon(Icons.Rounded.ContentCopy, contentDescription = "Kopiraj podatke")
                    }
                }
                Row {
                    IconButton(onClick = onEdit) {
                        Icon(Icons.Rounded.Edit, contentDescription = "Uredi kontakt")
                    }
                    IconButton(onClick = onDelete) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Obriši kontakt", tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}

@Composable
private fun ContactEditorDialog(
    initial: DirectoryContact?,
    onDismiss: () -> Unit,
    onSave: (DirectoryContact) -> Unit
) {
    var name by remember { mutableStateOf(initial?.name ?: "") }
    var category by remember { mutableStateOf(initial?.resolvedCategory() ?: ContactCategory.STRANKA) }
    var address by remember { mutableStateOf(initial?.address ?: "") }
    var phone by remember { mutableStateOf(initial?.phone ?: "") }
    var email by remember { mutableStateOf(initial?.email ?: "") }
    var refNo by remember { mutableStateOf(initial?.referenceNumber ?: "") }
    var notes by remember { mutableStateOf(initial?.notes ?: "") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Nova adresa i broj" else "Uredi kontakt") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Ime / Naziv institucije *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                SelectorDropdown(
                    label = "Kategorija",
                    selected = category.labelHr,
                    options = ContactCategory.entries.map { it.labelHr },
                    onSelected = { label ->
                        category = ContactCategory.entries.first { it.labelHr == label }
                    }
                )
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text("Ulica, kućni broj, grad") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Telefonski broj") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("E-pošta") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = refNo,
                    onValueChange = { refNo = it },
                    label = { Text("OIB / Broj spisa / Soba") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Napomena") },
                    maxLines = 3,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(
                        (initial ?: DirectoryContact()).copy(
                            name = name.trim(),
                            category = category.name,
                            address = address.trim(),
                            phone = phone.trim(),
                            email = email.trim(),
                            referenceNumber = refNo.trim(),
                            notes = notes.trim()
                        )
                    )
                },
                enabled = name.isNotBlank()
            ) {
                Text("Spremi")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Odustani") }
        }
    )
}
