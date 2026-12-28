package com.watch.app.feature.notifications.push

import android.app.ActivityManager
import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.watch.app.BuildConfig
import com.watch.app.WatchApplication
import com.watch.app.core.contracts.UserResponse
import com.watch.app.core.network.ApiException
import com.watch.app.core.network.sessionFingerprint
import com.watch.app.feature.notifications.WatchNotificationManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.withTimeoutOrNull

/** FCM messages are hints. All notification content is fetched with the current Watch session. */
class PushWork(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (!WatchFirebase.configured) return Result.success()
        val app = applicationContext as? WatchApplication ?: return Result.failure()
        val graph = app.graph
        val cookies = graph.httpClient.cookieJar
        val fingerprint = cookies.sessionFingerprint(BuildConfig.DEFAULT_API_ORIGIN) ?: return Result.success()
        val expectedAccount = inputData.getString(ACCOUNT)
        return try {
            val user = graph.httpClient.get<UserResponse>("/auth/me").user
            if (expectedAccount != null && !user.id.equals(expectedAccount, true)) return Result.success()
            val manager = WatchNotificationManager(applicationContext)
            if (!manager.hasPostNotificationPermission()) return Result.success()
            if (inputData.getBoolean(REFRESH, false)) {
                val process = ActivityManager.RunningAppProcessInfo()
                ActivityManager.getMyMemoryState(process)
                if (process.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND) return Result.success()
                val page = graph.notificationsRepository.listNotifications(page = 1, includeScreenings = true)
                if (cookies.sessionFingerprint(BuildConfig.DEFAULT_API_ORIGIN) == fingerprint) {
                    manager.notifyNewItems(user.id, page.items)
                }
            } else {
                val push = AndroidPushRepository(graph.httpClient)
                if (!push.enabled()) return Result.success()
                val token = withTimeoutOrNull(30_000) { WatchFirebase.token() } ?: return Result.retry()
                if (cookies.sessionFingerprint(BuildConfig.DEFAULT_API_ORIGIN) == fingerprint) push.register(token)
            }
            Result.success()
        } catch (e: CancellationException) {
            throw e
        } catch (e: ApiException) {
            if (e.status == null || e.status in 500..599 || e.status == 429) Result.retry() else Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val ACCOUNT = "account"
        private const val REFRESH = "refresh"
        private const val REGISTER_WORK = "watch_push_registration"
        private const val REFRESH_WORK = "watch_push_refresh"

        fun enqueueRegistration(context: Context, accountId: String? = null) {
            enqueue(context, REGISTER_WORK, workDataOf(ACCOUNT to accountId))
        }

        fun enqueueRefresh(context: Context) {
            enqueue(context, REFRESH_WORK, workDataOf(REFRESH to true))
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(REGISTER_WORK)
            WorkManager.getInstance(context).cancelUniqueWork(REFRESH_WORK)
        }

        private fun enqueue(context: Context, name: String, data: androidx.work.Data) {
            if (!WatchFirebase.configured) return
            val request = OneTimeWorkRequestBuilder<PushWork>()
                .setInputData(data)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(name, ExistingWorkPolicy.REPLACE, request)
        }
    }
}
