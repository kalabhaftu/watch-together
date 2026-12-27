package com.watch.app.feature.rooms

import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchBanner
import com.watch.app.core.design.WatchSecondaryButton
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun RoomCoverPanel(roomId: String, repository: RoomCoverRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var settings by remember(roomId) { mutableStateOf<RoomCoverSettings?>(null) }
    var image by remember(roomId) { mutableStateOf<android.graphics.Bitmap?>(null) }
    var selected by remember(roomId) { mutableStateOf<ByteArray?>(null) }
    var error by remember(roomId) { mutableStateOf<String?>(null) }
    var notice by remember(roomId) { mutableStateOf<String?>(null) }
    var busy by remember(roomId) { mutableStateOf(false) }
    var confirmRemove by remember(roomId) { mutableStateOf(false) }
    var attempt by remember(roomId) { mutableIntStateOf(0) }

    LaunchedEffect(roomId, attempt) {
        try { settings = repository.settings(roomId); error = null }
        catch (e: CancellationException) { throw e }
        catch (e: Exception) { settings = null; error = e.message ?: "Could not load room cover." }
    }
    LaunchedEffect(roomId, settings?.revision) {
        image = null
        if (settings?.hasCover == true) {
            try { image = repository.image(roomId) }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { error = e.message ?: "Could not load the cover image." }
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null && !busy) {
            busy = true
            error = null
            notice = null
            selected = null
            scope.launch {
                try { selected = prepareRoomCover(context, uri) }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { error = e.message ?: "Could not prepare the image." }
                finally { busy = false }
            }
        }
    }
    fun change(remove: Boolean) {
        val png = selected
        if (busy || (!remove && png == null)) return
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                settings = if (remove) repository.remove(roomId) else repository.save(roomId, requireNotNull(png))
                selected = null
                notice = if (remove) "Room cover removed." else "Room cover saved."
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { error = (e.message ?: "Could not change the room cover.") + " Refresh before retrying." }
            finally { busy = false; confirmRemove = false }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        error?.let { WatchBanner(message = it, isError = true) }
        notice?.let { Text(it) }
        val current = settings
        if (current != null) {
            val preview = selected?.let { bytes ->
                remember(bytes) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }
            } ?: image
            if (preview != null) {
                Image(preview.asImageBitmap(), contentDescription = "Room cover",
                    modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f), contentScale = ContentScale.Crop)
            } else if (!current.hasCover) Text("This room has no cover image.")
            if (current.canManage) {
                Text("Choose a JPEG, PNG or WebP up to 10 MiB and 16 million pixels.")
                WatchSecondaryButton(text = "Choose cover image", enabled = !busy, onClick = {
                    picker.launch(arrayOf("image/jpeg", "image/png", "image/webp"))
                })
                if (selected != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(enabled = !busy, onClick = { change(false) }) { Text("Save cover") }
                    TextButton(enabled = !busy, onClick = { selected = null }) { Text("Cancel") }
                }
                if (current.hasCover) TextButton(enabled = !busy, onClick = { confirmRemove = true }) { Text("Remove cover") }
            }
        }
        WatchSecondaryButton(text = "Refresh cover", enabled = !busy, onClick = { selected = null; attempt++ })
    }
    if (confirmRemove) AlertDialog(
        onDismissRequest = { if (!busy) confirmRemove = false },
        title = { Text("Remove room cover?") },
        confirmButton = { TextButton(enabled = !busy, onClick = { change(true) }) { Text("Remove") } },
        dismissButton = { TextButton(enabled = !busy, onClick = { confirmRemove = false }) { Text("Cancel") } },
    )
}
