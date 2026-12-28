package com.watch.app.feature.player.torrent

import com.frostwire.jlibtorrent.TorrentHandle
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.util.concurrent.TimeUnit

/** Reads only pieces that libtorrent has verified against the torrent's hashes. */
internal class TorrentRangeReader(
    private val file: File,
    val size: Long,
    private val fileOffset: Long,
    private val pieceLength: Int,
    private val withHandle: ((TorrentHandle) -> Boolean) -> Boolean,
    private val isClosed: () -> Boolean,
) {
    fun read(position: Long, length: Int): ByteArray {
        if (position < 0 || length <= 0 || position > size - length || pieceLength <= 0)
            throw IOException("Invalid torrent range.")
        val first = ((fileOffset + position) / pieceLength).toInt()
        val last = ((fileOffset + position + length - 1) / pieceLength).toInt()
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(45)
        while (!isClosed()) {
            val available = withHandle { handle ->
                if (!handle.isValid) throw IOException("Torrent session ended.")
                var ready = true
                for (piece in first..last) {
                    if (!handle.havePiece(piece)) {
                        handle.setPieceDeadline(piece, 0)
                        ready = false
                    }
                }
                ready
            }
            if (available) {
                return RandomAccessFile(file, "r").use {
                    it.seek(position)
                    ByteArray(length).also(it::readFully)
                }
            }
            if (System.nanoTime() >= deadline) throw IOException("Timed out waiting for verified torrent pieces.")
            try { Thread.sleep(100) } catch (e: InterruptedException) {
                Thread.currentThread().interrupt()
                throw IOException("Torrent playback was interrupted.", e)
            }
        }
        throw IOException("Torrent playback stopped.")
    }
}
