package clubrugby.app

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import clubrugby.core.ClubRugby
import clubrugby.core.PublishedStore
import clubrugby.core.Summaries

/** The app's state: the service, and how the data on the device stands. */
class AppState(val service: ClubRugby) {
    var generatedAt by mutableStateOf<String?>(null)
        private set
    var isSyncing by mutableStateOf(false)
        private set
    var syncError by mutableStateOf<String?>(null)
        private set

    /** Bumped after a sync brings new data, so screens reload. */
    var revision by mutableIntStateOf(0)
        private set

    val asOf: String? get() = generatedAt?.let { Summaries.asOf(it) }

    /** Loads what's on the device, then brings it up to date. */
    suspend fun start() {
        generatedAt = service.store.cachedGeneratedAt()
        sync()
    }

    suspend fun sync(force: Boolean = false) {
        if (isSyncing) return
        isSyncing = true
        try {
            when (val outcome = service.store.sync(force)) {
                is PublishedStore.SyncOutcome.UpToDate -> generatedAt = outcome.generatedAt
                is PublishedStore.SyncOutcome.Updated -> {
                    generatedAt = outcome.generatedAt
                    revision++
                }
            }
            syncError = null
        } catch (error: Exception) {
            syncError = error.message
        } finally {
            isSyncing = false
        }
    }
}
