package com.watch.app.feature.player.relay

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.WritableByteChannel

/** Separates the initialization boxes and complete movie fragments written by Media3. */
internal class HlsFragmentSink : WritableByteChannel {
    data class Fragment(val bytes: ByteArray, val endUs: Long)
    var sampleTimeUs = 0L
    var initialization: ByteArray? = null
        private set
    val fragments = ArrayDeque<Fragment>()
    private var pending = ByteArray(0)
    private val init = ByteArrayOutputStream()
    private val fragment = ByteArrayOutputStream()
    private var open = true

    override fun isOpen() = open
    override fun close() { open = false }

    override fun write(source: ByteBuffer): Int {
        if (!open) throw IOException("HLS output is closed.")
        val size = source.remaining()
        require(size <= LIMIT && pending.size + size <= LIMIT * 2) { "HLS fragment is too large." }
        val incoming = ByteArray(size)
        source.get(incoming)
        pending += incoming
        var offset = 0
        while (pending.size - offset >= 8) {
            val header = ByteBuffer.wrap(pending, offset, 8).order(ByteOrder.BIG_ENDIAN)
            val length = header.int.toLong() and 0xffffffffL
            val typeBytes = ByteArray(4)
            header.get(typeBytes)
            val type = typeBytes.toString(Charsets.US_ASCII)
            require(length in 8..LIMIT.toLong()) { "Invalid HLS output box." }
            if (pending.size - offset < length) break
            if (type == "moof" && initialization == null) {
                require(init.size() > 0) { "HLS initialization is missing." }
                initialization = init.toByteArray()
                init.reset()
            }
            val out = if (initialization == null) init else fragment
            out.write(pending, offset, length.toInt())
            require(out.size() <= LIMIT) { "HLS fragment is too large." }
            offset += length.toInt()
            if (type == "mdat") {
                require(initialization != null && fragments.size < 4) { "Invalid HLS fragment." }
                fragments.addLast(Fragment(fragment.toByteArray(), sampleTimeUs))
                fragment.reset()
            }
        }
        if (offset > 0) pending = pending.copyOfRange(offset, pending.size)
        return size
    }

    private companion object { const val LIMIT = 4 * 1024 * 1024 }
}
