package com.watch.app.core.offline

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.watch.app.WatchApplication
import com.watch.app.core.contracts.UserResponse
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.flow.first
import java.util.concurrent.TimeUnit

/** Replays only the signed-in account's durable messages using their original idempotency IDs. */
class OutboxRetryWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val account = inputData.getString(ACCOUNT_ID) ?: return Result.failure()
        val graph = (applicationContext as WatchApplication).graph
        val viewer = try {
            graph.httpClient.get<UserResponse>("/auth/me").user
        } catch (e: ApiException) {
            return if (e.status == null || e.status >= 500) Result.retry() else Result.success()
        }
        if (!viewer.id.equals(account, ignoreCase = true)) return Result.success()

        val pending = graph.outboxStore.entriesFlow.first().filter {
            it.expectedAccountId.equals(account, ignoreCase = true) && it.retryable && it.attempts < MAX_ATTEMPTS
        }
        var retry = false
        for (entry in pending) {
            try {
                when (entry.scopeType) {
                    "room" -> graph.roomChatRepository.sendMessage(
                        entry.scopeId, entry.content, entry.clientMessageId, account, entry.replyToMessageId, entry.attachmentIds,
                        entry.includePlaybackTime,
                    )
                    "dm" -> graph.directMessagesRepository.sendMessage(
                        entry.scopeId, entry.content, entry.clientMessageId, account, entry.replyToMessageId, entry.attachmentIds,
                    )
                    else -> {
                        graph.outboxStore.markFailed(entry.clientMessageId, "Unknown message destination.", false)
                        continue
                    }
                }
                graph.outboxStore.remove(entry.clientMessageId)
            } catch (e: ApiException) {
                if (e.status == 401) return Result.success()
                val transient = e.status == null || e.status == 429 || e.status >= 500
                graph.outboxStore.markFailed(entry.clientMessageId, e.message, transient)
                if (transient && entry.attempts + 1 < MAX_ATTEMPTS) retry = true
            }
        }
        return if (retry) Result.retry() else Result.success()
    }

    companion object {
        private const val ACCOUNT_ID = "account_id"
        private const val MAX_ATTEMPTS = 8

        fun schedule(context: Context, accountId: String) {
            val request = OneTimeWorkRequestBuilder<OutboxRetryWorker>()
                .setInputData(workDataOf(ACCOUNT_ID to accountId.lowercase()))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setInitialDelay(15, TimeUnit.SECONDS)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("watch_outbox_${accountId.lowercase()}", ExistingWorkPolicy.KEEP, request)
        }
    }
}
