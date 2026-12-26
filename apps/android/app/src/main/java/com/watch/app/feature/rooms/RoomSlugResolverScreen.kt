package com.watch.app.feature.rooms

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.CancellationException

@Composable
fun RoomSlugResolverScreen(
    slug: String,
    linkOrigin: String,
    repository: RoomSlugRepository,
    onOpenRoom: (String) -> Unit,
    onBack: () -> Unit,
) {
    var error by remember(slug, linkOrigin) { mutableStateOf<String?>(null) }
    var attempt by remember(slug, linkOrigin) { mutableStateOf(0) }
    LaunchedEffect(slug, linkOrigin, repository, attempt) {
        error = null
        val roomId = try {
            repository.resolve(slug, linkOrigin)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = e.message ?: "Could not open this room link."
            null
        }
        if (roomId != null) onOpenRoom(roomId)
    }
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Open room link", style = MaterialTheme.typography.headlineSmall)
        val message = error
        if (message == null) {
            CircularProgressIndicator()
            Text("Checking room access…")
        } else {
            WatchBanner(message = message, isError = true)
            WatchSecondaryButton(text = "Retry", onClick = { attempt++ })
        }
        WatchSecondaryButton(text = "Back", onClick = onBack)
    }
}
