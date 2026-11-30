package com.example.ui

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.data.ArchiveItem
import com.example.data.ArchiveItemType
import com.example.data.DeadlineItem
import com.example.data.DirectoryContact
import com.example.data.LexArhivDatabase
import com.example.data.LexArhivRepository
import com.example.data.PlannerTask
import com.example.data.ResolvedCase
import com.example.data.UiState
import com.example.media.DocumentPdfExporter
import com.example.security.AesVaultManager
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID

data class PendingDownload(
    val fileName: String,
    val mimeType: String,
    val bytes: ByteArray
)

class LexArhivViewModel(
    private val repository: LexArhivRepository,
    val vaultManager: AesVaultManager
) : ViewModel() {

    val archiveState: StateFlow<UiState<List<ArchiveItem>>> =
        repository.observeArchiveItems()
            .map<List<ArchiveItem>, UiState<List<ArchiveItem>>> { UiState.Success(it) }
            .catch { emit(UiState.Error(it.localizedMessage ?: "Greška pri čitanju arhive")) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Loading)

    val deadlinesState: StateFlow<UiState<List<DeadlineItem>>> =
        repository.observeDeadlines()
            .map<List<DeadlineItem>, UiState<List<DeadlineItem>>> { UiState.Success(it) }
            .catch { emit(UiState.Error(it.localizedMessage ?: "Greška pri čitanju rokova")) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Loading)

    val plannerState: StateFlow<UiState<List<PlannerTask>>> =
        repository.observePlannerTasks()
            .map<List<PlannerTask>, UiState<List<PlannerTask>>> { UiState.Success(it) }
            .catch { emit(UiState.Error(it.localizedMessage ?: "Greška pri čitanju planera")) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Loading)

    val contactsState: StateFlow<UiState<List<DirectoryContact>>> =
        repository.observeContacts()
            .map<List<DirectoryContact>, UiState<List<DirectoryContact>>> { UiState.Success(it) }
            .catch { emit(UiState.Error(it.localizedMessage ?: "Greška pri čitanju adresara")) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Loading)

    val resolvedCasesState: StateFlow<UiState<List<ResolvedCase>>> =
        repository.observeResolvedCases()
            .map<List<ResolvedCase>, UiState<List<ResolvedCase>>> { UiState.Success(it) }
            .catch { emit(UiState.Error(it.localizedMessage ?: "Greška pri čitanju sporova")) }
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000L), UiState.Loading)

    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    private val _pendingDownload = MutableStateFlow<PendingDownload?>(null)
    val pendingDownload: StateFlow<PendingDownload?> = _pendingDownload.asStateFlow()

    private val _studioTarget = MutableStateFlow<ArchiveItem?>(null)
    val studioTarget: StateFlow<ArchiveItem?> = _studioTarget.asStateFlow()

    private val _dopisPrefill = MutableStateFlow<Pair<String, String>?>(null)
    val dopisPrefill: StateFlow<Pair<String, String>?> = _dopisPrefill.asStateFlow()

    private val _isBusy = MutableStateFlow(false)
    val isBusy: StateFlow<Boolean> = _isBusy.asStateFlow()

    fun notify(msg: String) {
        _messages.tryEmit(msg)
    }

    fun requestDownload(fileName: String, mimeType: String, bytes: ByteArray) {
        _pendingDownload.value = PendingDownload(fileName, mimeType, bytes)
    }

    fun completePendingDownload(context: Context, targetUri: Uri?) {
        val pending = _pendingDownload.value ?: return
        _pendingDownload.value = null
        if (targetUri == null) return
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                DocumentPdfExporter.writeToUri(context, targetUri, pending.bytes)
            }.onSuccess {
                notify("Preuzeto na uređaj: ${pending.fileName}")
            }.onFailure { err ->
                notify("Greška pri preuzimanju: ${err.localizedMessage ?: "nepoznata greška"}")
            }
            _isBusy.value = false
        }
    }

    fun openInStudio(item: ArchiveItem) {
        _studioTarget.value = item
    }

    fun clearStudioTarget() {
        _studioTarget.value = null
    }

    fun prefillDopis(subject: String, body: String) {
        _dopisPrefill.value = subject to body
    }

    fun clearDopisPrefill() {
        _dopisPrefill.value = null
    }

    fun uploadFileToVault(
        context: Context,
        uri: Uri,
        title: String,
        rubrika: String,
        docDateEpochMs: Long,
        caseNumber: String,
        notes: String,
        encrypt: Boolean
    ) {
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                val imported = DocumentPdfExporter.readFromUri(context, uri)
                val itemType = when {
                    imported.mimeType.startsWith("image/") -> ArchiveItemType.IMAGE
                    imported.mimeType.startsWith("video/") -> ArchiveItemType.VIDEO
                    else -> ArchiveItemType.DOCUMENT
                }
                val textPreview = if (imported.mimeType.startsWith("text/") && imported.bytes.size <= 35000) {
                    imported.bytes.toString(Charsets.UTF_8)
                } else {
                    ""
                }
                val vaultRes = vaultManager.encryptAndStore(
                    plainBytes = imported.bytes,
                    fileBaseName = imported.fileName,
                    encrypt = encrypt
                )
                val item = ArchiveItem(
                    title = title.ifBlank { imported.fileName },
                    rubrika = rubrika,
                    itemType = itemType.name,
                    docDateEpochMs = docDateEpochMs,
                    fileName = imported.fileName,
                    mimeType = imported.mimeType,
                    sizeBytes = vaultRes.sizeBytes,
                    encrypted = vaultRes.encrypted,
                    sha256 = vaultRes.sha256,
                    localFileName = vaultRes.localFileName,
                    textContent = textPreview,
                    caseNumber = caseNumber,
                    notes = notes
                )
                repository.saveArchiveItem(item)
                encrypt
            }.onSuccess { encrypted ->
                notify(if (encrypted) "Spremljeno i zaštićeno (AES-256) na uređaju." else "Spremljeno u lokalnu arhivu.")
            }.onFailure { err ->
                notify("Greška pri uvozu: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun saveBytesToVault(
        plainBytes: ByteArray,
        title: String,
        rubrika: String,
        itemType: ArchiveItemType,
        fileName: String,
        mimeType: String,
        docDateEpochMs: Long = System.currentTimeMillis(),
        textContent: String = "",
        recipientName: String = "",
        caseNumber: String = "",
        notes: String = "",
        encrypt: Boolean = true,
        existingItem: ArchiveItem? = null
    ) {
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                val vaultRes = vaultManager.encryptAndStore(plainBytes, fileName, encrypt)
                val oldLocal = existingItem?.localFileName.orEmpty()
                val model = (existingItem ?: ArchiveItem()).copy(
                    title = title,
                    rubrika = rubrika,
                    itemType = itemType.name,
                    docDateEpochMs = docDateEpochMs,
                    fileName = fileName,
                    mimeType = mimeType,
                    sizeBytes = vaultRes.sizeBytes,
                    encrypted = vaultRes.encrypted,
                    sha256 = vaultRes.sha256,
                    localFileName = vaultRes.localFileName,
                    textContent = textContent,
                    recipientName = recipientName,
                    caseNumber = caseNumber,
                    notes = notes
                )
                repository.saveArchiveItem(model)
                if (oldLocal.isNotBlank() && oldLocal != vaultRes.localFileName) {
                    vaultManager.deleteVaultFile(oldLocal)
                }
            }.onSuccess {
                notify("Spremljeno u privatni trezor uređaja.")
            }.onFailure { err ->
                notify("Greška pri spremanju: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun saveDopis(
        existingId: String,
        title: String,
        recipientName: String,
        caseNumber: String,
        rubrika: String,
        docDateEpochMs: Long,
        body: String,
        notes: String,
        encryptPdfInVault: Boolean
    ) {
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                val pdfBytes = DocumentPdfExporter.generateTextPdf(
                    title = title,
                    subtitle = "Službeni dopis",
                    metaLines = listOfNotNull(
                        recipientName.takeIf { it.isNotBlank() }?.let { "Primatelj: $it" },
                        caseNumber.takeIf { it.isNotBlank() }?.let { "Poslovni broj: $it" }
                    ),
                    bodyText = body
                )
                val safeFile = "${title.take(30).replace(Regex("[^a-zA-Z0-9_\\-]"), "_")}.pdf"
                val vaultRes = vaultManager.encryptAndStore(pdfBytes, safeFile, encryptPdfInVault)
                val model = ArchiveItem(
                    id = existingId.ifBlank { UUID.randomUUID().toString() },
                    title = title,
                    rubrika = rubrika,
                    itemType = ArchiveItemType.DOPIS.name,
                    docDateEpochMs = docDateEpochMs,
                    fileName = safeFile,
                    mimeType = "application/pdf",
                    sizeBytes = vaultRes.sizeBytes,
                    encrypted = vaultRes.encrypted,
                    sha256 = vaultRes.sha256,
                    localFileName = vaultRes.localFileName,
                    textContent = body,
                    recipientName = recipientName,
                    caseNumber = caseNumber,
                    notes = notes
                )
                repository.saveArchiveItem(model)
            }.onSuccess {
                notify("Dopis spremljen na uređaj.")
            }.onFailure { err ->
                notify("Greška: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun updateArchiveMetadata(item: ArchiveItem) {
        viewModelScope.launch {
            repository.saveArchiveItem(item)
            notify("Podaci ažurirani.")
        }
    }

    fun toggleItemEncryption(item: ArchiveItem) {
        viewModelScope.launch {
            if (!vaultManager.hasLocalFile(item.localFileName)) {
                notify("Datoteka nema lokalni privitak.")
                return@launch
            }
            _isBusy.value = true
            runCatching {
                val plain = vaultManager.decryptToBytes(item.localFileName, item.encrypted)
                val targetEncrypted = !item.encrypted
                val newVault = vaultManager.encryptAndStore(plain, item.fileName.ifBlank { item.title }, targetEncrypted)
                repository.saveArchiveItem(
                    item.copy(
                        encrypted = targetEncrypted,
                        localFileName = newVault.localFileName,
                        sha256 = newVault.sha256,
                        sizeBytes = newVault.sizeBytes
                    )
                )
                vaultManager.deleteVaultFile(item.localFileName)
                targetEncrypted
            }.onSuccess { enc ->
                notify(if (enc) "AES-256 enkripcija uključena." else "Enkripcija isključena.")
            }.onFailure { err ->
                notify("Greška enkripcije: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun downloadArchiveItem(item: ArchiveItem) {
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                if (item.localFileName.isNotBlank() && vaultManager.hasLocalFile(item.localFileName)) {
                    val bytes = vaultManager.decryptToBytes(item.localFileName, item.encrypted)
                    requestDownload(
                        fileName = item.fileName.ifBlank { "${item.title}.bin" },
                        mimeType = item.mimeType.ifBlank { "application/octet-stream" },
                        bytes = bytes
                    )
                } else if (item.textContent.isNotBlank()) {
                    val pdfBytes = DocumentPdfExporter.generateTextPdf(
                        title = item.title,
                        subtitle = item.rubrika,
                        metaLines = emptyList(),
                        bodyText = item.textContent
                    )
                    requestDownload("${item.title.take(30)}.pdf", "application/pdf", pdfBytes)
                } else {
                    notify("Datoteka nema spremljen sadržaj.")
                }
            }.onFailure { err ->
                notify("Greška pri dešifriranju: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun shareArchiveItem(context: Context, item: ArchiveItem) {
        viewModelScope.launch {
            _isBusy.value = true
            runCatching {
                val file: File
                val mime: String
                if (item.localFileName.isNotBlank() && vaultManager.hasLocalFile(item.localFileName)) {
                    file = vaultManager.decryptToTempFile(
                        item.localFileName,
                        item.encrypted,
                        item.fileName.ifBlank { "dokument_${item.id}" }
                    )
                    mime = item.mimeType.ifBlank { "*/*" }
                } else {
                    val pdfBytes = DocumentPdfExporter.generateTextPdf(
                        title = item.title,
                        subtitle = item.rubrika,
                        metaLines = emptyList(),
                        bodyText = item.textContent.ifBlank { item.notes.ifBlank { item.title } }
                    )
                    val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
                    file = File(exportDir, "lexarhiv_${item.id}.pdf").apply { writeBytes(pdfBytes) }
                    mime = "application/pdf"
                }
                DocumentPdfExporter.shareFile(context, file, mime, "Podijeli: ${item.title}")
            }.onFailure { err ->
                notify("Greška: ${err.localizedMessage}")
            }
            _isBusy.value = false
        }
    }

    fun deleteArchiveItem(item: ArchiveItem) {
        viewModelScope.launch {
            repository.deleteArchiveItem(item.id)
            vaultManager.deleteVaultFile(item.localFileName)
            notify("Obrisano iz arhive.")
        }
    }

    fun saveDeadline(item: DeadlineItem) {
        viewModelScope.launch {
            repository.saveDeadline(item)
            notify("Rok spremljen.")
        }
    }

    fun toggleDeadline(item: DeadlineItem) {
        viewModelScope.launch {
            repository.setDeadlineCompleted(item.id, !item.completed)
        }
    }

    fun deleteDeadline(id: String) {
        viewModelScope.launch {
            repository.deleteDeadline(id)
            notify("Rok obrisan.")
        }
    }

    fun savePlannerTask(task: PlannerTask) {
        viewModelScope.launch {
            repository.savePlannerTask(task)
            notify("Zadatak spremljen.")
        }
    }

    fun togglePlannerCheck(task: PlannerTask, checkIndex: Int) {
        viewModelScope.launch {
            val parsed = task.parsedChecks().toMutableList()
            if (checkIndex !in parsed.indices) return@launch
            val current = parsed[checkIndex]
            parsed[checkIndex] = current.copy(done = !current.done)
            val encoded = parsed.map { it.encode() }
            val allDone = parsed.isNotEmpty() && parsed.all { it.done }
            repository.savePlannerTask(task.copy(checks = encoded, completed = allDone))
        }
    }

    fun togglePlannerTaskCompleted(task: PlannerTask) {
        viewModelScope.launch {
            repository.savePlannerTask(task.copy(completed = !task.completed))
        }
    }

    fun deletePlannerTask(taskId: String) {
        viewModelScope.launch {
            repository.deletePlannerTask(taskId)
            notify("Zadatak obrisan.")
        }
    }

    fun saveContact(contact: DirectoryContact) {
        viewModelScope.launch {
            repository.saveContact(contact)
            notify("Kontakt spremljen.")
        }
    }

    fun deleteContact(id: String) {
        viewModelScope.launch {
            repository.deleteContact(id)
            notify("Kontakt obrisan.")
        }
    }

    fun saveResolvedCase(item: ResolvedCase) {
        viewModelScope.launch {
            repository.saveResolvedCase(item)
            notify("Spor spremljen u lokalnu bazu.")
        }
    }

    fun deleteResolvedCase(id: String) {
        viewModelScope.launch {
            repository.deleteResolvedCase(id)
            notify("Spor obrisan.")
        }
    }

    companion object {
        val Factory: ViewModelProvider.Factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val db = LexArhivDatabase.getInstance(app)
                LexArhivViewModel(
                    repository = LexArhivRepository(db),
                    vaultManager = AesVaultManager(app)
                )
            }
        }
    }
}
