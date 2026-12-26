package com.watch.app.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchDangerButton
import com.watch.app.core.design.WatchEmptyState
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun AdminScreen(
    repository: AccountRepository,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()

    var loading by remember { mutableStateOf(true) }
    var restricted by remember { mutableStateOf(false) }
    var overview by remember { mutableStateOf<AdminOverviewData?>(null) }
    var escalations by remember { mutableStateOf<List<ReportEscalationItem>>(emptyList()) }
    var nextCursor by remember { mutableStateOf<String?>(null) }
    var busyId by remember { mutableStateOf<String?>(null) }
    var banner by remember { mutableStateOf<String?>(null) }
    var bannerError by remember { mutableStateOf(false) }

    fun load(cursor: String? = null, append: Boolean = false) {
        scope.launch {
            if (!append) loading = true
            restricted = false
            try {
                if (!append) {
                    overview = repository.getAdminOverview()
                }
                val page = repository.listReportEscalations(cursor = cursor)
                escalations = if (append) (escalations + page.items).distinctBy { it.reportId } else page.items
                nextCursor = page.nextCursor
            } catch (e: ApiException) {
                if (e.status == 403) {
                    restricted = true
                } else {
                    banner = e.message
                    bannerError = true
                }
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(Unit) { load() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(onClick = onBack) {
                    WatchIcon(WatchIcons.ArrowLeft01, "Back")
                }
                Text("Admin console", style = MaterialTheme.typography.headlineLarge)
            }
            if (!restricted) {
                IconButton(onClick = { load() }, enabled = !loading) {
                    WatchIcon(WatchIcons.Refresh01, "Refresh admin overview")
                }
            }
        }

        if (banner != null) {
            WatchBanner(message = banner!!, isError = bannerError)
        }

        if (loading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = WatchTokens.colorTextPrimary)
            }
        } else if (restricted) {
            WatchEmptyState(
                title = "Administrative access required",
                description = "This account is not allowlisted for Watch operational overview or escalated report review.",
                icon = WatchIcons.SecurityCheck,
                actionLabel = "Go back",
                onAction = onBack,
            )
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                overview?.let { stats ->
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("System overview", style = MaterialTheme.typography.titleLarge)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                AdminMetricCard(
                                    label = "Rooms",
                                    value = stats.roomCount.toString(),
                                    modifier = Modifier.weight(1f),
                                )
                                AdminMetricCard(
                                    label = "Browser sessions",
                                    value = stats.runningBrowserSessions.toString(),
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            AdminMetricCard(
                                label = "Stored media",
                                value = formatAdminBytes(stats.storedMediaBytes),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }

                item {
                    Text("Escalated report queue", style = MaterialTheme.typography.titleLarge)
                }

                if (escalations.isEmpty()) {
                    item {
                        WatchEmptyState(
                            title = "No open escalations",
                            description = "All escalated room message reports have been reviewed.",
                            icon = WatchIcons.Tick02,
                        )
                    }
                } else {
                    items(escalations, key = { it.reportId }) { item ->
                        WatchSurfaceCard(elevated = true) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        item.reason.uppercase(Locale.US),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = WatchTokens.colorAccent,
                                        fontWeight = FontWeight.Bold,
                                    )
                                    Text(
                                        item.createdAt.take(10),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = WatchTokens.colorTextMuted,
                                    )
                                }
                                Text(item.note, style = MaterialTheme.typography.bodyMedium)
                                Text(
                                    "Report ${item.reportId} · Room ${item.roomId}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = WatchTokens.colorTextMuted,
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    WatchPrimaryButton(
                                        text = "Resolve",
                                        busy = busyId == item.reportId,
                                        enabled = busyId == null,
                                        onClick = {
                                            scope.launch {
                                                busyId = item.reportId
                                                try {
                                                    repository.reviewReportEscalation(item.reportId, "resolved")
                                                    escalations = escalations.filterNot { it.reportId == item.reportId }
                                                    banner = "Escalation resolved."
                                                    bannerError = false
                                                } catch (e: ApiException) {
                                                    banner = e.message
                                                    bannerError = true
                                                } finally {
                                                    busyId = null
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                    )
                                    WatchDangerButton(
                                        text = "Dismiss",
                                        busy = busyId == item.reportId,
                                        enabled = busyId == null,
                                        onClick = {
                                            scope.launch {
                                                busyId = item.reportId
                                                try {
                                                    repository.reviewReportEscalation(item.reportId, "dismissed")
                                                    escalations = escalations.filterNot { it.reportId == item.reportId }
                                                    banner = "Escalation dismissed."
                                                    bannerError = false
                                                } catch (e: ApiException) {
                                                    banner = e.message
                                                    bannerError = true
                                                } finally {
                                                    busyId = null
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                        }
                    }

                    if (nextCursor != null) {
                        item {
                            WatchSecondaryButton(
                                text = "Load more escalations",
                                onClick = { load(cursor = nextCursor, append = true) },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminMetricCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
) {
    WatchSurfaceCard(modifier = modifier, elevated = true) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, style = MaterialTheme.typography.bodySmall, color = WatchTokens.colorTextSecondary)
            Text(value, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
        }
    }
}

private fun formatAdminBytes(bytes: Long): String {
    if (bytes < 1024L) return "$bytes B"
    val kib = bytes / 1024.0
    if (kib < 1024.0) return String.format(Locale.US, "%.1f KiB", kib)
    val mib = kib / 1024.0
    if (mib < 1024.0) return String.format(Locale.US, "%.1f MiB", mib)
    return String.format(Locale.US, "%.2f GiB", mib / 1024.0)
}
