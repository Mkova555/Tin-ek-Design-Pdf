package com.example.data

import kotlinx.coroutines.flow.Flow

class LexArhivRepository(private val db: LexArhivDatabase) {

    fun observeArchiveItems(): Flow<List<ArchiveItem>> = db.archiveDao().observeAll()
    suspend fun saveArchiveItem(item: ArchiveItem) =
        db.archiveDao().upsert(item.copy(updatedAtMs = System.currentTimeMillis()))
    suspend fun deleteArchiveItem(id: String) = db.archiveDao().deleteById(id)

    fun observeDeadlines(): Flow<List<DeadlineItem>> = db.deadlineDao().observeAll()
    suspend fun saveDeadline(item: DeadlineItem) =
        db.deadlineDao().upsert(item.copy(updatedAtMs = System.currentTimeMillis()))
    suspend fun setDeadlineCompleted(id: String, completed: Boolean) =
        db.deadlineDao().setCompleted(id, completed)
    suspend fun deleteDeadline(id: String) = db.deadlineDao().deleteById(id)

    fun observePlannerTasks(): Flow<List<PlannerTask>> = db.plannerDao().observeAll()
    suspend fun savePlannerTask(task: PlannerTask) =
        db.plannerDao().upsert(task.copy(updatedAtMs = System.currentTimeMillis()))
    suspend fun deletePlannerTask(id: String) = db.plannerDao().deleteById(id)

    fun observeContacts(): Flow<List<DirectoryContact>> = db.contactDao().observeAll()
    suspend fun saveContact(contact: DirectoryContact) =
        db.contactDao().upsert(contact.copy(updatedAtMs = System.currentTimeMillis()))
    suspend fun deleteContact(id: String) = db.contactDao().deleteById(id)

    fun observeResolvedCases(): Flow<List<ResolvedCase>> = db.resolvedCaseDao().observeAll()
    suspend fun saveResolvedCase(item: ResolvedCase) =
        db.resolvedCaseDao().upsert(item.copy(updatedAtMs = System.currentTimeMillis()))
    suspend fun deleteResolvedCase(id: String) = db.resolvedCaseDao().deleteById(id)
}
