package com.watch.app.feature.rooms

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException

/** Private cover images remain in memory and are discarded with the room view. */
@Composable
internal fun RoomCoverThumbnail(repository: RoomCoverRepository, roomId: String, revision: Int?, guest: Boolean) {
    var image by remember(roomId, revision, guest) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(repository, roomId, revision, guest) {
        if (revision != null && revision > 0) {
            try { image = repository.image(roomId, guest) }
            catch (e: CancellationException) { throw e }
            catch (_: Exception) { image = null }
        }
    }
    image?.let {
        Image(it.asImageBitmap(), contentDescription = null,
            modifier = Modifier.size(40.dp).clip(RoundedCornerShape(8.dp)), contentScale = ContentScale.Crop)
    }
}
