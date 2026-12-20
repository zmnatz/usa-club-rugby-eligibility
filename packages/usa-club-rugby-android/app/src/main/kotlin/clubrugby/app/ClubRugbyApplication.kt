package clubrugby.app

import android.app.Application
import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import clubrugby.core.ClubRugby
import clubrugby.core.HttpSource
import clubrugby.core.PublishedStore
import java.io.File
import java.util.concurrent.TimeUnit

/** Holds the one [ClubRugby] the app, its worker and its screens share, and schedules the
 *  daily sync. */
class ClubRugbyApplication : Application() {
    val service: ClubRugby by lazy {
        ClubRugby(PublishedStore(HttpSource(BuildConfig.DATA_URL), File(filesDir, "published-data")))
    }

    override fun onCreate() {
        super.onCreate()
        // The data changes once a night, so one sync a day on any network keeps it current.
        val request = PeriodicWorkRequestBuilder<SyncWorker>(1, TimeUnit.DAYS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(this)
            .enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.KEEP, request)
    }
}

val Context.service: ClubRugby get() = (applicationContext as ClubRugbyApplication).service

/** Brings the data on the device up to date in the background. */
class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result =
        runCatching { applicationContext.service.store.sync() }
            .fold(onSuccess = { Result.success() }, onFailure = { Result.retry() })
}
