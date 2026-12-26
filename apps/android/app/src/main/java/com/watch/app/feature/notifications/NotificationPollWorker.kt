package com.watch.app.feature.notifications

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.watch.app.WatchApplication
import com.watch.app.core.network.ApiException
import java.util.concurrent.TimeUnit

class NotificationPollWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = applicationContext as? WatchApplication ?: return Result.failure()
        val repository = NotificationsRepository(app.graph.httpClient)
        val manager = WatchNotificationManager(applicationContext)

        return try {
            val page = repository.listNotifications(page = 1, includeScreenings = true)
            manager.notifyNewItems(page.items)
            Result.success()
        } catch (e: ApiException) {
            when (e.status) {
                401, 403 -> Result.success()
                null -> Result.retry()
                in 500..599 -> Result.retry()
                else -> Result.success()
            }
        } catch (_: Throwable) {
            Result.retry()
        }
    }

    companion object {
        private const val WORK_NAME = "watch_notification_poll"

        fun schedule(context: Context) {
            WatchNotificationManager(context).ensureChannel()
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<NotificationPollWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }
}
