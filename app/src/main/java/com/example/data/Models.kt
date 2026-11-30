package com.example.data

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import java.util.UUID

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

enum class ArchiveItemType(val labelHr: String) {
    DOCUMENT("Dokument"),
    DOPIS("Dopis"),
    IMAGE("Slika"),
    VIDEO("Video");

    companion object {
        fun fromRaw(raw: String): ArchiveItemType =
            entries.firstOrNull { it.name == raw } ?: DOCUMENT
    }
}

enum class PriorityLevel(val labelHr: String) {
    HIGH("Hitno"),
    MEDIUM("Srednje"),
    LOW("Nisko");

    companion object {
        fun fromRaw(raw: String): PriorityLevel =
            entries.firstOrNull { it.name == raw } ?: MEDIUM
    }
}

enum class ContactCategory(val labelHr: String) {
    STRANKA("Stranka"),
    SUD("Sud"),
    ODVJETNIK("Odvjetnik / Bilježnik"),
    INSTITUCIJA("Institucija"),
    OSTALO("Ostalo");

    companion object {
        fun fromRaw(raw: String): ContactCategory =
            entries.firstOrNull { it.name == raw } ?: OSTALO
    }
}

enum class CaseOutcome(val labelHr: String) {
    USPJESNO_RIJESENO("Uspješno riješeno"),
    NAGODBA("Nagodba"),
    PRAVOMOCNA_PRESUDA("Pravomoćna presuda"),
    OBUSTAVLJENO("Obustavljen postupak");

    companion object {
        fun fromRaw(raw: String): CaseOutcome =
            entries.firstOrNull { it.name == raw } ?: USPJESNO_RIJESENO
    }
}

@Entity(
    tableName = "archive_items",
    indices = [Index(value = ["docDateEpochMs"]), Index(value = ["rubrika"])]
)
data class ArchiveItem(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val title: String = "",
    val rubrika: String = "Dokumenti",
    val itemType: String = ArchiveItemType.DOCUMENT.name,
    val docDateEpochMs: Long = System.currentTimeMillis(),
    val fileName: String = "",
    val mimeType: String = "application/octet-stream",
    val sizeBytes: Long = 0L,
    val encrypted: Boolean = true,
    val sha256: String = "",
    val localFileName: String = "",
    val textContent: String = "",
    val recipientName: String = "",
    val caseNumber: String = "",
    val notes: String = "",
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    fun resolvedType(): ArchiveItemType = ArchiveItemType.fromRaw(itemType)
}

@Entity(
    tableName = "deadlines",
    indices = [Index(value = ["dueDateEpochMs"])]
)
data class DeadlineItem(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val title: String = "",
    val caseNumber: String = "",
    val authority: String = "",
    val rubrika: String = "Sudski spisi",
    val dueDateEpochMs: Long = System.currentTimeMillis(),
    val priority: String = PriorityLevel.HIGH.name,
    val completed: Boolean = false,
    val notes: String = "",
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    fun resolvedPriority(): PriorityLevel = PriorityLevel.fromRaw(priority)
}

@Entity(
    tableName = "planner_tasks",
    indices = [Index(value = ["dueDateEpochMs"])]
)
data class PlannerTask(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val title: String = "",
    val description: String = "",
    val rubrika: String = "Planer",
    val priority: String = PriorityLevel.MEDIUM.name,
    val dueDateEpochMs: Long = System.currentTimeMillis(),
    val completed: Boolean = false,
    val checks: List<String> = emptyList(),
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    fun resolvedPriority(): PriorityLevel = PriorityLevel.fromRaw(priority)

    fun parsedChecks(): List<CheckStep> = checks.map { raw ->
        val done = raw.startsWith("1|")
        val text = if (raw.length >= 2 && (raw.startsWith("1|") || raw.startsWith("0|"))) {
            raw.substring(2)
        } else {
            raw
        }
        CheckStep(text = text, done = done)
    }
}

data class CheckStep(val text: String, val done: Boolean) {
    fun encode(): String = "${if (done) "1" else "0"}|${text.take(200)}"
}

@Entity(
    tableName = "contacts",
    indices = [Index(value = ["name"])]
)
data class DirectoryContact(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val name: String = "",
    val category: String = ContactCategory.STRANKA.name,
    val address: String = "",
    val phone: String = "",
    val email: String = "",
    val referenceNumber: String = "",
    val notes: String = "",
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    fun resolvedCategory(): ContactCategory = ContactCategory.fromRaw(category)
}

@Entity(
    tableName = "resolved_cases",
    indices = [Index(value = ["resolvedDateEpochMs"])]
)
data class ResolvedCase(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val title: String = "",
    val caseNumber: String = "",
    val disputeType: String = "Građanski spor",
    val court: String = "",
    val opposingParty: String = "",
    val outcome: String = CaseOutcome.USPJESNO_RIJESENO.name,
    val awardedAmount: String = "",
    val resolvedDateEpochMs: Long = System.currentTimeMillis(),
    val legalSummary: String = "",
    val rubrika: String = "Riješeni sporovi",
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    fun resolvedOutcome(): CaseOutcome = CaseOutcome.fromRaw(outcome)
}

data class DopisTemplate(
    val id: String,
    val title: String,
    val rubrika: String,
    val subject: String,
    val body: String
)

object LexDefaults {
    val defaultRubrike = listOf(
        "Dopisi",
        "Sudski spisi",
        "Ugovori",
        "Slike i video",
        "Računi",
        "Punomoći",
        "Ostalo"
    )

    val disputeTypes = listOf(
        "Građanski spor",
        "Radni spor",
        "Trgovački spor",
        "Naknada štete",
        "Ovrha",
        "Upravni spor",
        "Obiteljsko pravo"
    )

    val dopisTemplates = listOf(
        DopisTemplate(
            id = "opomena",
            title = "Opomena pred tužbu",
            rubrika = "Dopisi",
            subject = "OPOMENA PRED TUŽBU",
            body = """Poštovani,

ovim putem Vas pozivamo da u roku od 8 dana od primitka ovog dopisa podmirite dospjelo potraživanje.

Ukoliko u ostavljenom roku ne postupite po ovom pozivu, bit ćemo prisiljeni pokrenuti odgovarajući postupak.

S poštovanjem,"""
        ),
        DopisTemplate(
            id = "odgovor_tuzba",
            title = "Odgovor na tužbu",
            rubrika = "Sudski spisi",
            subject = "ODGOVOR NA TUŽBU",
            body = """NASLOVNOM SUDU

U predmetu br. [BROJ PREDMETA], u zakonskom roku podnosimo odgovor na tužbu.

1. Osporen je osnov i visina tužbenog zahtjeva.
2. Predlažemo uvid u priložene dokaze.

S poštovanjem,"""
        ),
        DopisTemplate(
            id = "prigovor",
            title = "Prigovor",
            rubrika = "Sudski spisi",
            subject = "PRIGOVOR na rješenje",
            body = """NASLOVNOM TIJELU / SUDU

Protiv zaprimljenog rješenja podnosimo pravovremeni prigovor.

Obrazloženje:
[UPIŠITE RAZLOGE PRIGOVORA]

S poštovanjem,"""
        ),
        DopisTemplate(
            id = "zahtjev",
            title = "Zahtjev",
            rubrika = "Dopisi",
            subject = "ZAHTJEV za dostavu dokumentacije",
            body = """Poštovani,

molimo da nam u najkraćem roku dostavite traženu dokumentaciju za našu evidenciju.

Zahvaljujemo.
S poštovanjem,"""
        ),
        DopisTemplate(
            id = "prazan",
            title = "Prazan dopis",
            rubrika = "Dopisi",
            subject = "Službeni dopis",
            body = """Poštovani,



S poštovanjem,"""
        )
    )
}
