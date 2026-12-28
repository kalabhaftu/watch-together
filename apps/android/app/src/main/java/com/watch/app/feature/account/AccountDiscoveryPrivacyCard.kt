package com.watch.app.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.network.ApiException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun AccountDiscoveryPrivacyCard(accountId: String, repository: AccountRepository) {
    val scope = rememberCoroutineScope()
    var privacy by remember(accountId) { mutableStateOf<DiscoveryPrivacy?>(null) }
    var attempt by remember(accountId) { mutableIntStateOf(0) }
    var saving by remember(accountId) { mutableStateOf(false) }
    var error by remember(accountId) { mutableStateOf<String?>(null) }
    var notice by remember(accountId) { mutableStateOf<String?>(null) }

    LaunchedEffect(accountId, attempt) {
        privacy = null
        error = null
        try {
            privacy = repository.getDiscoveryPrivacy()
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (e: ApiException) {
            error = e.message
        } catch (_: Exception) {
            error = "Could not load discovery privacy. Try again."
        }
    }

    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Discovery privacy", style = MaterialTheme.typography.titleLarge)
            val current = privacy
            if (current != null) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Allow people to find me by username", Modifier.weight(1f))
                    Switch(checked = current.findableByUsername, enabled = !saving, onCheckedChange = { next ->
                        if (!saving && next != current.findableByUsername) {
                            saving = true
                            error = null
                            notice = null
                            scope.launch {
                                try {
                                    privacy = repository.updateDiscoveryPrivacy(next)
                                    notice = "Discovery privacy updated."
                                } catch (cancel: CancellationException) {
                                    throw cancel
                                } catch (e: Exception) {
                                    privacy = null
                                    error = if (e is ApiException) e.message else "Could not update discovery privacy. Retry to check the current setting."
                                } finally {
                                    saving = false
                                }
                            }
                        }
                    })
                }
                Text(
                    "Turning this off hides you from username search. Friends and visible recent participants can still interact with you.",
                    style = MaterialTheme.typography.bodySmall,
                    color = WatchColors.textSecondary,
                )
            } else if (error == null) {
                Text("Loading discovery privacy…", color = WatchColors.textSecondary)
            }
            if (saving) Text("Saving discovery privacy…", color = WatchColors.textSecondary)
            error?.let {
                WatchBanner(it, isError = true)
                WatchSecondaryButton("Reload setting", { notice = null; attempt++ }, enabled = !saving)
            }
            notice?.let { WatchBanner(it) }
        }
    }
}
