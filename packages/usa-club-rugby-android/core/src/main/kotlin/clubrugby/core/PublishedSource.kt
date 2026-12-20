package clubrugby.core

import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Where the published files come from: the site over HTTPS, or a directory. */
fun interface PublishedSource {
    /** The bytes of one published file, by its path under the data directory, e.g.
     *  "verdicts/nova.json". Throws [PublishedException.Missing] when there is none. */
    suspend fun read(path: String): ByteArray
}

sealed class PublishedException(message: String) : Exception(message) {
    class Missing(val path: String) : PublishedException("No published file \"$path\".")
    class Http(val path: String, val status: Int) : PublishedException("$path: HTTP $status.")
    class UnknownClub(val key: String) : PublishedException("No club \"$key\" in the published data.")
    class UnknownPlayer(val id: String) : PublishedException("No player \"$id\" in the published record.")
    class UnknownCompetition(val id: String) : PublishedException("No competition \"$id\" is published.")
    class UnknownMatch(val id: String) : PublishedException("No match record for fixture \"$id\".")
}

/** The published files over HTTPS. */
class HttpSource(private val baseUrl: String = DEFAULT_BASE_URL) : PublishedSource {
    override suspend fun read(path: String): ByteArray = withContext(Dispatchers.IO) {
        val connection = URI("${baseUrl.trimEnd('/')}/$path").toURL().openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            when (val status = connection.responseCode) {
                404 -> throw PublishedException.Missing(path)
                in 200..299 -> connection.inputStream.use { it.readBytes() }
                else -> throw PublishedException.Http(path, status)
            }
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        /** Where the reference deployment publishes its nightly data. */
        const val DEFAULT_BASE_URL = "https://usa-club-rugby-eligibility.netlify.app/data"
    }
}

/** The published files in a directory: a build's `public/data`, or test fixtures. */
class DirectorySource(private val root: File) : PublishedSource {
    override suspend fun read(path: String): ByteArray = withContext(Dispatchers.IO) {
        val file = File(root, path)
        if (!file.isFile) throw PublishedException.Missing(path)
        file.readBytes()
    }
}
