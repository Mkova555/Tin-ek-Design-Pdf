package com.example.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

data class VaultSaveResult(
    val localFileName: String,
    val sha256: String,
    val sizeBytes: Long,
    val encrypted: Boolean
)

class AesVaultManager(private val context: Context) {

    private val vaultDir: File
        get() = File(context.filesDir, "vault").apply { if (!exists()) mkdirs() }

    private val tempDir: File
        get() = File(context.filesDir, "temp_decrypted").apply { if (!exists()) mkdirs() }

    private fun getOrCreateMasterKey(): SecretKey {
        return try {
            val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
            if (existing != null) return existing

            val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            keyGenerator.init(spec)
            keyGenerator.generateKey()
        } catch (_: Exception) {
            // Fallback local app-private AES-256 key if hardware keystore is unavailable (e.g. Robolectric JVM tests)
            val fallbackKeyFile = File(context.filesDir, ".vault_fallback.key")
            val keyBytes = if (fallbackKeyFile.exists()) {
                fallbackKeyFile.readBytes()
            } else {
                ByteArray(32).also {
                    SecureRandom().nextBytes(it)
                    fallbackKeyFile.writeBytes(it)
                }
            }
            SecretKeySpec(keyBytes, "AES")
        }
    }

    suspend fun encryptAndStore(
        plainBytes: ByteArray,
        fileBaseName: String,
        encrypt: Boolean = true
    ): VaultSaveResult = withContext(Dispatchers.IO) {
        val safeBase = fileBaseName.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(80)
        val sha = computeSha256(plainBytes)
        if (!encrypt) {
            val fileName = "${safeBase}_${System.currentTimeMillis()}.raw"
            File(vaultDir, fileName).writeBytes(plainBytes)
            return@withContext VaultSaveResult(
                localFileName = fileName,
                sha256 = sha,
                sizeBytes = plainBytes.size.toLong(),
                encrypted = false
            )
        }

        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateMasterKey())
        val iv = cipher.iv
        val cipherText = cipher.doFinal(plainBytes)

        val outFileName = "${safeBase}_${System.currentTimeMillis()}.enc"
        val outFile = File(vaultDir, outFileName)
        outFile.outputStream().use { out ->
            out.write(iv.size)
            out.write(iv)
            out.write(cipherText)
        }

        VaultSaveResult(
            localFileName = outFileName,
            sha256 = sha,
            sizeBytes = plainBytes.size.toLong(),
            encrypted = true
        )
    }

    suspend fun decryptToBytes(localFileName: String, encrypted: Boolean = true): ByteArray =
        withContext(Dispatchers.IO) {
            val file = File(vaultDir, localFileName)
            require(file.exists()) { "Datoteka nije pronađena u lokalnom trezoru." }
            if (!encrypted || localFileName.endsWith(".raw")) {
                return@withContext file.readBytes()
            }
            val raw = file.readBytes()
            require(raw.size > 2) { "Oštećen kriptirani zapis." }
            val ivLen = raw[0].toInt() and 0xFF
            require(raw.size > 1 + ivLen) { "Neispravan IV vektor." }
            val iv = raw.copyOfRange(1, 1 + ivLen)
            val cipherText = raw.copyOfRange(1 + ivLen, raw.size)

            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateMasterKey(), GCMParameterSpec(128, iv))
            cipher.doFinal(cipherText)
        }

    suspend fun decryptToTempFile(
        localFileName: String,
        encrypted: Boolean,
        outputFileName: String
    ): File = withContext(Dispatchers.IO) {
        val bytes = decryptToBytes(localFileName, encrypted)
        val safeName = outputFileName.replace(Regex("[^a-zA-Z0-9._\\-]"), "_")
        val tempFile = File(tempDir, safeName)
        tempFile.writeBytes(bytes)
        tempFile
    }

    suspend fun deleteVaultFile(localFileName: String) = withContext(Dispatchers.IO) {
        if (localFileName.isBlank()) return@withContext
        val file = File(vaultDir, localFileName)
        if (file.exists()) file.delete()
    }

    fun hasLocalFile(localFileName: String): Boolean {
        if (localFileName.isBlank()) return false
        return File(vaultDir, localFileName).exists()
    }

    fun computeSha256(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "lexarhiv_vault_master_key_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}
