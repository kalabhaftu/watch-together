package com.watch.app.feature.player.peer

import android.content.Context
import android.net.Uri
import android.os.ParcelFileDescriptor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import livekit.org.webrtc.DataChannel
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private const val CHUNK = 60 * 1024
private const val MAX_FILE = 1024L * 1024 * 1024 * 1024
private val mimePattern = Regex("video/(mp4|webm|ogg|quicktime|x-matroska)", RegexOption.IGNORE_CASE)

internal data class PeerFileMetadata(val size: Long, val mime: String)

private fun parseMessage(bytes: ByteArray): JsonObject? = runCatching {
    require(bytes.size <= 256)
    Json.parseToJsonElement(bytes.toString(Charsets.UTF_8)) as JsonObject
}.getOrNull()

private fun DataChannel.sendBytes(bytes: ByteArray, binary: Boolean): Boolean {
    if (state() != DataChannel.State.OPEN) return false
    val buffer = ByteBuffer.allocateDirect(bytes.size)
    buffer.put(bytes)
    buffer.flip()
    return send(DataChannel.Buffer(buffer, binary))
}

private fun DataChannel.sendJson(value: JsonObject) = sendBytes(value.toString().toByteArray(), false)

/** Reads are called on Media3's loader thread. The data channel never blocks that thread's callbacks. */
internal class PeerFileReader(private val channel: DataChannel, private val onClose: () -> Unit) {
    private data class Pending(val length: Int, val result: CompletableFuture<ByteArray>)
    private val pending = ConcurrentHashMap<Int, Pending>()
    private val next = AtomicInteger(1)
    @Volatile private var closed = false
    @Volatile var metadata: PeerFileMetadata? = null
        private set
    var onMetadata: ((PeerFileMetadata) -> Unit)? = null

    fun receive(bytes: ByteArray, binary: Boolean) {
        if (closed) return
        if (!binary) {
            val obj = parseMessage(bytes)
            val size = obj?.get("size")?.jsonPrimitive?.longOrNull
            val mime = obj?.get("mime")?.jsonPrimitive?.content
            if (metadata != null || obj?.get("type")?.jsonPrimitive?.content != "meta" ||
                size == null || size !in 1..MAX_FILE || mime == null || !mimePattern.matches(mime)) {
                close()
                return
            }
            metadata = PeerFileMetadata(size, mime)
            onMetadata?.invoke(requireNotNull(metadata))
            return
        }
        if (bytes.size !in 5..CHUNK + 4) { close(); return }
        val id = ByteBuffer.wrap(bytes, 0, 4).order(ByteOrder.BIG_ENDIAN).int
        val request = pending.remove(id)
        if (request == null || bytes.size != request.length + 4) { close(); return }
        request.result.complete(bytes.copyOfRange(4, bytes.size))
    }

    fun read(start: Long, length: Int): ByteArray {
        val size = metadata?.size ?: throw IOException("Peer file is not ready.")
        if (closed || start < 0 || length !in 1..CHUNK || start > size - length || pending.size >= 8)
            throw IOException("Peer range is unavailable.")
        val id = next.getAndIncrement()
        val result = CompletableFuture<ByteArray>()
        pending[id] = Pending(length, result)
        try {
            val message = buildJsonObject {
                put("type", "read")
                put("id", id.toLong() and 0xffffffffL)
                put("start", start)
                put("length", length)
            }
            if (!channel.sendJson(message)) throw IOException("Peer channel disconnected.")
            return result.get(12, TimeUnit.SECONDS)
        } catch (e: Exception) {
            close()
            throw IOException("Peer range could not be read.", e)
        } finally {
            pending.remove(id)
        }
    }

    @Synchronized fun close() {
        if (closed) return
        closed = true
        pending.values.forEach { it.result.completeExceptionally(IOException("Peer disconnected.")) }
        pending.clear()
        onClose()
    }
}

/** Serves only bounded reads of the user-selected file while the room authorization lease is live. */
internal class PeerFileHost(
    private val context: Context,
    private val uri: Uri,
    private val size: Long,
    private val mime: String,
    private val channel: DataChannel,
    private val scope: CoroutineScope,
    private val allowed: () -> Boolean,
    private val fail: () -> Unit,
) {
    private val active = AtomicInteger(0)
    private var windowStart = 0L
    private var count = 0

    fun announce() {
        if (size !in 1..MAX_FILE || !mimePattern.matches(mime) || !channel.sendJson(buildJsonObject {
                put("type", "meta")
                put("size", size)
                put("mime", mime)
            })) fail()
    }

    fun receive(bytes: ByteArray, binary: Boolean) {
        val obj = if (!binary) parseMessage(bytes) else null
        val id = obj?.get("id")?.jsonPrimitive?.longOrNull
        val start = obj?.get("start")?.jsonPrimitive?.longOrNull
        val length = obj?.get("length")?.jsonPrimitive?.intOrNull
        val now = System.currentTimeMillis()
        if (now - windowStart >= 10000) { windowStart = now; count = 0 }
        if (!allowed() || obj?.get("type")?.jsonPrimitive?.content != "read" || id == null || id !in 0..0xffffffffL ||
            start == null || length == null || length !in 1..CHUNK || start < 0 || start > size - length ||
            ++count > 2000 || channel.bufferedAmount() > 1024 * 1024 || active.incrementAndGet() > 8) {
            fail()
            return
        }
        scope.launch {
            try {
                val bytesRead = withContext(Dispatchers.IO) {
                    val descriptor = context.contentResolver.openFileDescriptor(uri, "r")
                        ?: throw IOException("File is unavailable.")
                    ParcelFileDescriptor.AutoCloseInputStream(descriptor).use { input ->
                        val buffer = ByteBuffer.allocate(length + 4).order(ByteOrder.BIG_ENDIAN)
                        buffer.putInt(id.toInt())
                        var offset = start
                        while (buffer.hasRemaining()) {
                            val read = input.channel.read(buffer, offset)
                            if (read <= 0) throw IOException("File range is unavailable.")
                            offset += read
                        }
                        buffer.array()
                    }
                }
                if (!allowed() || !channel.sendBytes(bytesRead, true)) fail()
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (_: Exception) {
                fail()
            } finally {
                active.decrementAndGet()
            }
        }
    }
}
