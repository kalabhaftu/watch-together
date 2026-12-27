package com.watch.app.feature.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.contracts.MediaAsset
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton

/** Opens a processing notification's owned asset without exposing other library entries. */
@Composable
internal fun MediaProcessingScreen(assetId: String, repository: MediaLibraryRepository, onBack: () -> Unit) {
    var attempt by remember(assetId) { mutableIntStateOf(0) }
    var asset by remember(assetId) { mutableStateOf<MediaAsset?>(null) }
    var error by remember(assetId) { mutableStateOf<String?>(null) }
    LaunchedEffect(assetId, attempt) {
        error = null
        try {
            asset = repository.listAssets().firstOrNull { it.id.equals(assetId, ignoreCase = true) }
            if (asset == null) error = "This media is no longer available."
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Could not load this media."
        }
    }
    val current = asset
    if (current != null) {
        MediaProcessingDialog(current, repository, onBack)
    } else {
        Column(Modifier.fillMaxSize().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center) {
            val message = error
            if (message == null) CircularProgressIndicator() else {
                WatchBanner(message = message, isError = true)
                WatchSecondaryButton("Retry", { attempt++ })
                WatchSecondaryButton("Back", onBack)
            }
        }
    }
}
