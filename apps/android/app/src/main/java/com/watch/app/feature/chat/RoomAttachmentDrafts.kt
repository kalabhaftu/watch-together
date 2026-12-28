package com.watch.app.feature.chat

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.watch.app.core.contracts.MessageAttachment
import com.watch.app.core.files.readSelectedAttachment
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

internal const val MAX_ROOM_ATTACHMENTS = 5
private const val MAX_ROOM_ATTACHMENT_BYTES = 4 * 1024 * 1024

internal data class RoomAttachmentDraft(
    val id: String = UUID.randomUUID().toString(),
    val uri: Uri,
    val name: String,
    val size: Long?,
    val uploaded: MessageAttachment? = null,
    val uploading: Boolean = false,
    val error: String? = null,
)

/** Selected files stay local until the message is sent or an upload is retried. */
internal class RoomAttachmentDrafts {
    val items = mutableStateListOf<RoomAttachmentDraft>()
    var selecting by mutableStateOf(false)
        private set
    val busy: Boolean get() = selecting || items.any { it.uploading }

    suspend fun add(context: Context, uris: List<Uri>): String? {
        if (selecting) return null
        selecting = true
        return try {
            val available = (MAX_ROOM_ATTACHMENTS - items.size).coerceAtLeast(0)
            val selected = withContext(Dispatchers.IO) {
                uris.distinct().take(available).mapNotNull { uri ->
                    try {
                        if (uri.scheme != "content") return@mapNotNull null
                        var name = "Attachment"
                        var size: Long? = null
                        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                            if (cursor.moveToFirst()) {
                                val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                                if (nameIndex >= 0) name = cursor.getString(nameIndex)?.takeIf { it.isNotBlank() } ?: name
                                if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) size = cursor.getLong(sizeIndex)
                            }
                        }
                        if ((size ?: 0) > MAX_ROOM_ATTACHMENT_BYTES || size == 0L) null
                        else RoomAttachmentDraft(uri = uri, name = name, size = size)
                    } catch (cancel: CancellationException) {
                        throw cancel
                    } catch (_: Exception) {
                        null
                    }
                }
            }
            val fresh = selected.filterNot { candidate -> items.any { it.uri == candidate.uri } }
            items.addAll(fresh.take((MAX_ROOM_ATTACHMENTS - items.size).coerceAtLeast(0)))
            if (uris.distinct().size > available) "You can attach up to $MAX_ROOM_ATTACHMENTS files."
            else if (selected.size < uris.distinct().size) "Some files could not be read or exceed 4 MiB."
            else null
        } finally {
            selecting = false
        }
    }

    suspend fun upload(context: Context, roomId: String, repository: RoomChatRepository, id: String) {
        val draft = items.find { it.id == id } ?: return
        if (draft.uploaded != null || draft.uploading) return
        update(draft.copy(uploading = true, error = null))
        try {
            val (name, bytes) = readSelectedAttachment(context, draft.uri, MAX_ROOM_ATTACHMENT_BYTES)
            requireNotNull(bytes) { "The file is empty, unreadable, or exceeds 4 MiB." }
            val uploaded = repository.uploadAttachment(roomId, name, bytes)
            update(draft.copy(uploaded = uploaded))
        } catch (cancel: CancellationException) {
            update(draft)
            throw cancel
        } catch (e: Exception) {
            update(draft.copy(error = e.message ?: "Attachment upload failed."))
            throw e
        }
    }

    suspend fun uploadAll(context: Context, roomId: String, repository: RoomChatRepository): List<MessageAttachment> {
        val ids = items.map { it.id }
        ids.forEach { upload(context, roomId, repository, it) }
        return items.filter { it.id in ids }.map { requireNotNull(it.uploaded) }
    }

    fun remove(id: String): MessageAttachment? {
        val draft = items.find { it.id == id } ?: return null
        if (draft.uploading) return null
        items.remove(draft)
        return draft.uploaded
    }

    fun removeSubmitted(ids: List<String>) {
        items.removeAll { it.uploaded?.id in ids }
    }

    private fun update(draft: RoomAttachmentDraft) {
        val index = items.indexOfFirst { it.id == draft.id }
        if (index >= 0) items[index] = draft
    }
}
