package com.watch.app.feature.social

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

internal data class DmAttachmentDraft(
    val id: String = UUID.randomUUID().toString(),
    val uri: Uri,
    val name: String,
    val size: Long?,
    val uploaded: MessageAttachment? = null,
    val uploading: Boolean = false,
    val error: String? = null,
)

/** Files remain local until sending or retrying a failed upload. */
internal class DmAttachmentDrafts {
    val items = mutableStateListOf<DmAttachmentDraft>()
    var selecting by mutableStateOf(false)
        private set
    val busy: Boolean get() = selecting || items.any { it.uploading }

    suspend fun add(context: Context, uris: List<Uri>): String? {
        if (selecting) return null
        selecting = true
        return try {
            val available = (MAX_DM_ATTACHMENTS - items.size).coerceAtLeast(0)
            val distinct = uris.distinct().filterNot { uri -> items.any { it.uri == uri } }
            val selected = withContext(Dispatchers.IO) {
                distinct.take(available).mapNotNull { uri ->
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
                        if (size == 0L || (size ?: 0L) > MAX_DM_ATTACHMENT_BYTES) null
                        else DmAttachmentDraft(uri = uri, name = name, size = size)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        null
                    }
                }
            }
            items.addAll(selected.take((MAX_DM_ATTACHMENTS - items.size).coerceAtLeast(0)))
            when {
                distinct.size > available -> "You can attach up to $MAX_DM_ATTACHMENTS files."
                selected.size < distinct.size -> "Some files could not be read or exceed 4 MiB."
                else -> null
            }
        } finally {
            selecting = false
        }
    }

    suspend fun upload(context: Context, conversationId: String, repository: DirectMessagesRepository, id: String) {
        val draft = items.find { it.id == id } ?: return
        if (draft.uploaded != null || draft.uploading) return
        update(draft.copy(uploading = true, error = null))
        try {
            val (name, bytes) = readSelectedAttachment(context, draft.uri, MAX_DM_ATTACHMENT_BYTES)
            requireNotNull(bytes) { "The file is empty, unreadable, or exceeds 4 MiB." }
            val uploaded = repository.uploadAttachment(conversationId, name, bytes)
            update(draft.copy(uploaded = uploaded))
        } catch (e: CancellationException) {
            update(draft)
            throw e
        } catch (e: Exception) {
            update(draft.copy(error = e.message ?: "Attachment upload failed."))
            throw e
        }
    }

    suspend fun uploadAll(context: Context, conversationId: String, repository: DirectMessagesRepository): List<String> {
        val ids = items.map { it.id }
        ids.forEach { upload(context, conversationId, repository, it) }
        return ids.map { id -> requireNotNull(items.find { it.id == id }?.uploaded).id }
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

    private fun update(draft: DmAttachmentDraft) {
        val index = items.indexOfFirst { it.id == draft.id }
        if (index >= 0) items[index] = draft
    }
}
