package com.watch.app.feature.rooms

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import androidx.core.graphics.createBitmap
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

private const val MAX_SOURCE_BYTES = 10 * 1024 * 1024
private const val MAX_SOURCE_PIXELS = 16_000_000L

/** Prepare a bounded, static PNG before sending a user-selected image. */
internal suspend fun prepareRoomCover(context: Context, uri: Uri): ByteArray = withContext(Dispatchers.IO) {
    require(uri.scheme == "content") { "Choose an image from the device." }
    val resolver = context.contentResolver
    val type = resolver.getType(uri)?.lowercase()
    require(type in setOf("image/jpeg", "image/png", "image/webp")) { "Choose a JPEG, PNG or WebP image." }
    val bytes = resolver.openInputStream(uri)?.use { input ->
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            require(output.size() + count <= MAX_SOURCE_BYTES) { "Choose an image up to 10 MiB." }
            output.write(buffer, 0, count)
        }
        output.toByteArray()
    } ?: error("Could not open the image.")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    require(bounds.outMimeType in setOf("image/jpeg", "image/png", "image/webp") && bounds.outWidth > 0 &&
        bounds.outHeight > 0 && bounds.outWidth.toLong() * bounds.outHeight <= MAX_SOURCE_PIXELS) {
        "Choose an image with at most 16 million pixels."
    }
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX_ROOM_COVER_DIMENSION) sample *= 2
    val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
        ?: error("Could not decode the image.")
    val orientation = runCatching {
        ByteArrayInputStream(bytes).use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
    }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
    val matrix = Matrix().apply {
        when (orientation) {
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> setScale(-1f, 1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> setRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> setScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> { setRotate(90f); postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_90 -> setRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> { setRotate(-90f); postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_270 -> setRotate(270f)
        }
    }
    val oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    var scale = minOf(1.0, MAX_ROOM_COVER_DIMENSION.toDouble() / maxOf(oriented.width, oriented.height))
    while (scale * minOf(oriented.width, oriented.height) >= 1) {
        val width = maxOf(1, (oriented.width * scale).toInt())
        val height = maxOf(1, (oriented.height * scale).toInt())
        // A fresh sRGB bitmap also removes source color profiles and metadata.
        val scaled = createBitmap(width, height, Bitmap.Config.ARGB_8888)
        Canvas(scaled).drawBitmap(oriented, null, Rect(0, 0, width, height), Paint(Paint.FILTER_BITMAP_FLAG))
        val output = ByteArrayOutputStream()
        require(scaled.compress(Bitmap.CompressFormat.PNG, 100, output)) { "Could not prepare the image." }
        if (output.size() <= MAX_ROOM_COVER_BYTES) return@withContext output.toByteArray()
        scale *= 0.75
    }
    error("The image could not be reduced enough. Choose another image.")
}
