package com.watch.app.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import com.watch.app.core.contracts.SharedBrowserSession
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.IOException
import java.time.Instant

/** Renews a valid grant before expiry and disconnects immediately on a failed role change. */
@Composable
internal fun SharedBrowserCredentialRenewal(
    gateway: SharedBrowserGateway,
    session: SharedBrowserSession?,
    userId: String,
    connection: BrowserConnection?,
    onRenewed: (BrowserConnection, BrowserConnection) -> Unit,
    onFailure: (BrowserConnection) -> Unit,
) {
    val renewed by rememberUpdatedState(onRenewed)
    val failed by rememberUpdatedState(onFailure)
    val controller = session?.controllerUserId.equals(userId, ignoreCase = true)
    LaunchedEffect(gateway, session?.id, session?.status, session?.expiresAt, controller, connection) {
        val active = session?.takeIf { it.status == "running" } ?: return@LaunchedEffect
        val joined = connection ?: return@LaunchedEffect
        val sessionExpiry = runCatching { Instant.parse(active.expiresAt).toEpochMilli() }.getOrNull()
            ?: return@LaunchedEffect failed(joined)
        val remaining = joined.expiresAtMillis - System.currentTimeMillis()
        if (remaining <= 0) return@LaunchedEffect failed(joined)
        val roleChanged = joined.controller != controller
        val capped = joined.expiresAtMillis >= sessionExpiry
        coroutineScope {
            var disconnected = false
            fun disconnect() {
                if (!disconnected) {
                    disconnected = true
                    failed(joined)
                }
            }
            // Expiry must also be enforced while a renewal request is in flight.
            val expiry = launch {
                delay(remaining)
                disconnect()
            }
            try {
                if (!roleChanged) {
                    if (capped) {
                        expiry.join()
                        return@coroutineScope
                    }
                    val margin = minOf(30_000L, maxOf(1_000L, remaining / 10))
                    delay((remaining - margin).coerceAtLeast(0))
                }
                var retryDelay = 1_000L
                while (!disconnected) {
                    if (System.currentTimeMillis() >= joined.expiresAtMillis) {
                        disconnect()
                        break
                    }
                    try {
                        val next = gateway.join(active, userId)
                        if (!disconnected && System.currentTimeMillis() < joined.expiresAtMillis) renewed(joined, next)
                        else disconnect()
                        break
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (error: Exception) {
                        val transient = when (error) {
                            is ApiException -> error.status == null || error.status in setOf(408, 429) || error.status >= 500
                            is IOException -> true
                            else -> false
                        }
                        val timeLeft = joined.expiresAtMillis - System.currentTimeMillis()
                        if (roleChanged || !transient || timeLeft <= retryDelay) {
                            disconnect()
                            break
                        }
                        delay(retryDelay)
                        retryDelay = minOf(retryDelay * 2, 5_000L)
                    }
                }
            } finally {
                expiry.cancel()
            }
        }
    }
}
