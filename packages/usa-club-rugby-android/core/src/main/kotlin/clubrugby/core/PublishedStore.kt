package clubrugby.core

import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.DeserializationStrategy

/**
 * The published files kept on the device, so the app answers from disk, offline and
 * without waiting on the network.
 *
 * [sync] downloads the files every answer needs (the index, the player index, the
 * competitions and seasons lists and every club's verdicts) into a staging directory and
 * swaps it in whole, so a reader never sees half of one night's data and half of another's.
 * Anything else (a competition, its matches) is read from the site the first time it is
 * asked for and kept until the next night's data replaces it.
 */
class PublishedStore(
    private val remote: PublishedSource,
    private val root: File,
    private val maxConcurrentDownloads: Int = 8,
) {
    sealed interface SyncOutcome {
        val generatedAt: String

        /** The copy on the device was already this night's data. */
        data class UpToDate(override val generatedAt: String) : SyncOutcome

        /** A newer night's data replaced it. */
        data class Updated(override val generatedAt: String) : SyncOutcome
    }

    private val current get() = File(root, "current")
    private val memo = ConcurrentHashMap<String, Any>()
    private val syncing = Mutex()

    /** When the data on the device was calculated, or null before the first sync. */
    suspend fun cachedGeneratedAt(): String? = withContext(Dispatchers.IO) {
        val file = File(current, "index.json")
        if (!file.isFile) return@withContext null
        runCatching { PublishedJson.decodeFromString(PublishedIndex.serializer(), file.readText()).generatedAt }
            .getOrNull()
    }

    /** Brings the device's copy up to the site's. Cheap when nothing changed: one request
     *  for the index. */
    suspend fun sync(force: Boolean = false): SyncOutcome = syncing.withLock {
        val indexBytes = remote.read("index.json")
        val index = PublishedJson.decodeFromString(PublishedIndex.serializer(), indexBytes.decodeToString())
        if (!force && cachedGeneratedAt() == index.generatedAt) {
            return@withLock SyncOutcome.UpToDate(index.generatedAt)
        }

        val staging = File(root, "staging-${UUID.randomUUID()}")
        try {
            for (path in CORE_FILES) {
                val bytes = try {
                    remote.read(path)
                } catch (missing: PublishedException.Missing) {
                    if (path == "seasons.json") continue else throw missing
                }
                write(File(staging, path), bytes)
            }
            for (batch in index.clubs.map { it.key }.chunked(maxConcurrentDownloads)) {
                val files = coroutineScope {
                    batch.map { key -> async { key to remote.read("verdicts/$key.json") } }.awaitAll()
                }
                for ((key, bytes) in files) write(File(staging, "verdicts/$key.json"), bytes)
            }
            // The index goes last, so a staging directory with one is complete.
            write(File(staging, "index.json"), indexBytes)
            swapIn(staging)
        } catch (error: Throwable) {
            withContext(Dispatchers.IO) { staging.deleteRecursively() }
            throw error
        }
        memo.clear()
        SyncOutcome.Updated(index.generatedAt)
    }

    private suspend fun swapIn(staging: File) = withContext(Dispatchers.IO) {
        val old = File(root, "old-${UUID.randomUUID()}")
        if (current.exists()) Files.move(current.toPath(), old.toPath(), StandardCopyOption.ATOMIC_MOVE)
        Files.move(staging.toPath(), current.toPath(), StandardCopyOption.ATOMIC_MOVE)
        old.deleteRecursively()
    }

    private suspend fun write(file: File, bytes: ByteArray) = withContext(Dispatchers.IO) {
        file.parentFile?.mkdirs()
        val temporary = File(file.parentFile, "${file.name}.${UUID.randomUUID()}.tmp")
        temporary.writeBytes(bytes)
        Files.move(temporary.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }

    /** One published file, decoded: from memory, then the device, then the site (kept on
     *  the device for next time). */
    suspend fun <T : Any> file(path: String, deserializer: DeserializationStrategy<T>): T {
        @Suppress("UNCHECKED_CAST")
        memo[path]?.let { return it as T }
        val saved = File(current, path)
        val text = withContext(Dispatchers.IO) { if (saved.isFile) saved.readText() else null }
            ?: remote.read(path).also { runCatching { write(saved, it) } }.decodeToString()
        val decoded = PublishedJson.decodeFromString(deserializer, text)
        memo[path] = decoded
        return decoded
    }

    /** Like [file], but null when the site has no such file. */
    suspend fun <T : Any> optionalFile(path: String, deserializer: DeserializationStrategy<T>): T? =
        try {
            file(path, deserializer)
        } catch (_: PublishedException.Missing) {
            null
        }

    companion object {
        /** Files every sync downloads. `seasons.json` may be missing, in data with no Locked
         *  Season yet. */
        val CORE_FILES = listOf("players.json", "competitions.json", "seasons.json", "fixtures.json")
    }
}
