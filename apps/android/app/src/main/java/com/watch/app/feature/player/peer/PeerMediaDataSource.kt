package com.watch.app.feature.player.peer

import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.annotation.OptIn
import java.io.IOException

/** Media3 range requests over the opted-in WebRTC file channel. */
@OptIn(UnstableApi::class)
internal class PeerMediaDataSource(private val reader: PeerFileReader) : BaseDataSource(true) {
    private var uri: Uri? = null
    private var position = 0L
    private var remaining = 0L
    private var opened = false
    private var chunk = ByteArray(0)
    private var offset = 0

    override fun open(dataSpec: DataSpec): Long {
        transferInitializing(dataSpec)
        val size = reader.metadata?.size ?: throw IOException("Peer file is unavailable.")
        if (dataSpec.position > size) throw IOException("Peer range is outside the file.")
        uri = dataSpec.uri
        position = dataSpec.position
        remaining = if (dataSpec.length == C.LENGTH_UNSET.toLong()) size - position else minOf(dataSpec.length, size - position)
        opened = true
        transferStarted(dataSpec)
        return remaining
    }

    override fun read(buffer: ByteArray, bufferOffset: Int, length: Int): Int {
        if (length == 0) return 0
        if (remaining == 0L) return C.RESULT_END_OF_INPUT
        if (offset == chunk.size) {
            chunk = reader.read(position, minOf(60L * 1024, remaining).toInt())
            offset = 0
        }
        val count = minOf(length, chunk.size - offset)
        chunk.copyInto(buffer, bufferOffset, offset, offset + count)
        offset += count
        position += count
        remaining -= count
        bytesTransferred(count)
        return count
    }

    override fun getUri(): Uri? = uri

    override fun close() {
        uri = null
        chunk = ByteArray(0)
        offset = 0
        if (opened) {
            opened = false
            transferEnded()
        }
    }

    class Factory(private val reader: PeerFileReader) : DataSource.Factory {
        override fun createDataSource(): DataSource = PeerMediaDataSource(reader)
    }
}
