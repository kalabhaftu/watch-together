package com.watch.app.feature.account

import com.watch.app.core.network.WatchHttpClient
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/** Read and validate the complete export before opening the document picker. */
internal suspend fun WatchHttpClient.downloadAccountExport(): String =
    executeRaw("GET", "/auth/export/v10", null) { response ->
        if (!response.isSuccessful) throw toApiException(response)
        val body = requireNotNull(response.body) { "Account export is missing." }
        require(body.contentLength() <= ACCOUNT_EXPORT_MAX_BYTES) { "Export exceeds the size limit." }
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        body.byteStream().use { stream ->
            while (true) {
                val read = stream.read(buffer)
                if (read < 0) break
                require(output.size() + read <= ACCOUNT_EXPORT_MAX_BYTES) { "Export exceeds the size limit." }
                output.write(buffer, 0, read)
            }
        }
        val decoder = Charsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        val text = try {
            decoder.decode(ByteBuffer.wrap(output.toByteArray())).toString()
        } catch (_: java.nio.charset.CharacterCodingException) {
            throw IllegalArgumentException("Invalid account export encoding.")
        }
        val document = try {
            json.parseToJsonElement(text)
        } catch (_: IllegalArgumentException) {
            throw IllegalArgumentException("Invalid account export.")
        }
        require(isValidAccountExportV10(document) && hasUniqueReportedMessages(document)) { "Invalid account export." }
        text
    }

private fun hasUniqueReportedMessages(document: kotlinx.serialization.json.JsonElement): Boolean {
    val rooms = (document as JsonObject)["rooms"] as JsonObject
    val reports = rooms["messageReports"] as JsonArray
    val ids = reports.map { (it as JsonObject).exportText("messageId")!!.lowercase(java.util.Locale.ROOT) }
    return ids.toSet().size == ids.size
}
