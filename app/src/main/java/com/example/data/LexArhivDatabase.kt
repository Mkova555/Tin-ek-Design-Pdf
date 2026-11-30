package com.example.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import kotlinx.coroutines.flow.Flow
import org.json.JSONArray

class LexTypeConverters {
    @TypeConverter
    fun fromStringList(list: List<String>): String {
        val arr = JSONArray()
        list.forEach { arr.put(it) }
        return arr.toString()
    }

    @TypeConverter
    fun toStringList(raw: String): List<String> {
        if (raw.isBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            List(arr.length()) { i -> arr.optString(i, "") }
        }.getOrDefault(emptyList())
    }
}

@Dao
interface ArchiveDao {
    @Query("SELECT * FROM archive_items ORDER BY docDateEpochMs DESC")
    fun observeAll(): Flow<List<ArchiveItem>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: ArchiveItem)

    @Query("DELETE FROM archive_items WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface DeadlineDao {
    @Query("SELECT * FROM deadlines ORDER BY dueDateEpochMs ASC")
    fun observeAll(): Flow<List<DeadlineItem>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: DeadlineItem)

    @Query("UPDATE deadlines SET completed = :completed, updatedAtMs = :now WHERE id = :id")
    suspend fun setCompleted(id: String, completed: Boolean, now: Long = System.currentTimeMillis())

    @Query("DELETE FROM deadlines WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface PlannerDao {
    @Query("SELECT * FROM planner_tasks ORDER BY dueDateEpochMs ASC")
    fun observeAll(): Flow<List<PlannerTask>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(task: PlannerTask)

    @Query("DELETE FROM planner_tasks WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface ContactDao {
    @Query("SELECT * FROM contacts ORDER BY name ASC")
    fun observeAll(): Flow<List<DirectoryContact>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(contact: DirectoryContact)

    @Query("DELETE FROM contacts WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface ResolvedCaseDao {
    @Query("SELECT * FROM resolved_cases ORDER BY resolvedDateEpochMs DESC")
    fun observeAll(): Flow<List<ResolvedCase>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: ResolvedCase)

    @Query("DELETE FROM resolved_cases WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Database(
    entities = [
        ArchiveItem::class,
        DeadlineItem::class,
        PlannerTask::class,
        DirectoryContact::class,
        ResolvedCase::class
    ],
    version = 1,
    exportSchema = false
)
@TypeConverters(LexTypeConverters::class)
abstract class LexArhivDatabase : RoomDatabase() {
    abstract fun archiveDao(): ArchiveDao
    abstract fun deadlineDao(): DeadlineDao
    abstract fun plannerDao(): PlannerDao
    abstract fun contactDao(): ContactDao
    abstract fun resolvedCaseDao(): ResolvedCaseDao

    companion object {
        @Volatile
        private var INSTANCE: LexArhivDatabase? = null

        fun getInstance(context: Context): LexArhivDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    LexArhivDatabase::class.java,
                    "lexarhiv_local.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
