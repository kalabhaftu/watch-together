package com.watch.app.feature.catalog

import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.core.net.toUri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchPrimaryButton
import com.watch.app.core.design.WatchSecondaryButton

/** Guides the member through opening a provider and returning to room call controls. */
@Composable
internal fun CatalogStreamingGuide(site: CatalogSite, onBack: () -> Unit, onShare: () -> Unit) {
    val context = LocalContext.current
    var launched by rememberSaveable(site.url) { mutableStateOf(false) }
    var error by rememberSaveable(site.url) { mutableStateOf<String?>(null) }
    Column(
        Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        WatchSecondaryButton("Back to media", onBack)
        Text("Share from ${site.name}", style = MaterialTheme.typography.titleLarge)
        Text("1 · Open site", style = MaterialTheme.typography.titleSmall)
        Text("2 · Share screen", style = MaterialTheme.typography.titleSmall)
        if (!launched) {
            Text("Open the official site, sign in if needed, and choose what to watch.")
            WatchPrimaryButton("Open ${site.name}", {
                try {
                    context.startActivity(Intent(Intent.ACTION_VIEW, site.url.toUri()))
                    launched = true
                    error = null
                } catch (_: ActivityNotFoundException) {
                    error = "No application is available to open this site."
                } catch (_: SecurityException) {
                    error = "The device could not open this site."
                }
            })
        } else {
            CatalogGuideVideo()
            Text("Return to this room and choose Share screen. Select the app or screen in Android's consent dialog.")
            WatchPrimaryButton("Go to call controls", onShare)
            Text(
                "Device audio depends on Android and the service's capture permissions. Follow the service's official playback options.",
                style = MaterialTheme.typography.bodySmall,
                color = WatchColors.textSecondary,
            )
        }
        error?.let { WatchBanner(it, isError = true) }
    }
}
