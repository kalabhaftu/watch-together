package com.watch.app.core.files

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/** Read a selected attachment on the IO dispatcher, enforcing the limit even when size is unknown. */
internal suspend fun readSelectedAttachment(context: Context, uri: Uri, limit: Int): Pair<String, ByteArray?> =
    withContext(Dispatchers.IO) {
        require(uri.scheme == "content") { "Choose a file from the device." }
        val resolver = context.contentResolver
        var name = "attachment"
        var size: Long? = null
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIndex >= 0) name = cursor.getString(nameIndex)?.takeIf { it.isNotBlank() } ?: name
                if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) size = cursor.getLong(sizeIndex)
            }
        }
        if ((size ?: 0) > limit) return@withContext name to null
        val bytes = resolver.openInputStream(uri)?.use { input ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(16_384)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (count > limit - output.size()) return@withContext name to null
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        }
        name to bytes?.takeIf { it.isNotEmpty() }
    }
