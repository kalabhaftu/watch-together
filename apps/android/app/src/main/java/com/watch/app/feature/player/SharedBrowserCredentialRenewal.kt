package com.watch.app.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import com.watch.app.core.contracts.SharedBrowserSession
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import java.time.Instant

/** Refreshes a connected viewer's grant when its role changes or its grant expires. */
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
        val roleChanged = joined.controller != controller
        val remaining = (joined.expiresAtMillis - System.currentTimeMillis()).coerceAtLeast(0)
        val capped = joined.expiresAtMillis >= sessionExpiry
        if (!roleChanged) {
            if (capped) {
                delay(remaining)
                failed(joined)
                return@LaunchedEffect
            }
            val margin = minOf(30_000L, maxOf(1_000L, remaining / 10))
            delay(if (remaining < 2_000) remaining / 2 else (remaining - margin).coerceAtLeast(0))
        }
        try {
            renewed(joined, gateway.join(active, userId))
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            failed(joined)
        }
    }
}
