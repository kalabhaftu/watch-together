package com.watch.app.feature.player

import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.graphics.Rect
import android.os.Build
import android.util.Rational
import java.util.WeakHashMap
import kotlin.math.roundToInt

object PipHelper {
    private val sourceBounds = WeakHashMap<Activity, Rect>()
    private val videoRatios = WeakHashMap<Activity, Rational>()
    private val autoEnter = WeakHashMap<Activity, Boolean>()

    private fun aspectRatio(activity: Activity, width: Int = 16, height: Int = 9): Rational =
        videoRatios[activity] ?: Rational(width.coerceAtLeast(1), height.coerceAtLeast(1))

    private fun videoBounds(activity: Activity): Rect? {
        val bounds = sourceBounds[activity] ?: return null
        val ratio = videoRatios[activity]?.toFloat() ?: return Rect(bounds)
        if (bounds.isEmpty || ratio <= 0f) return null
        val width = minOf(bounds.width(), (bounds.height() * ratio).roundToInt()).coerceAtLeast(1)
        val height = minOf(bounds.height(), (bounds.width() / ratio).roundToInt()).coerceAtLeast(1)
        val left = bounds.left + (bounds.width() - width) / 2
        val top = bounds.top + (bounds.height() - height) / 2
        return Rect(left, top, left + width, top + height)
    }

    fun isSupported(activity: Activity): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    fun enterPip(activity: Activity, aspectWidth: Int = 16, aspectHeight: Int = 9): Boolean {
        if (!isSupported(activity)) return false
        val ratio = aspectRatio(activity, aspectWidth, aspectHeight)
        val params = PictureInPictureParams.Builder()
            .setAspectRatio(ratio)
            .apply {
                videoBounds(activity)?.let { setSourceRectHint(it) }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setAutoEnterEnabled(autoEnter[activity] == true)
                    setSeamlessResizeEnabled(true)
                }
            }
            .build()
        return runCatching { activity.enterPictureInPictureMode(params) }.getOrDefault(false)
    }

    fun updateAutoEnter(activity: Activity, shouldAutoEnter: Boolean) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !isSupported(activity)) return
        autoEnter[activity] = shouldAutoEnter
        val params = PictureInPictureParams.Builder()
            .setAspectRatio(aspectRatio(activity))
            .setAutoEnterEnabled(shouldAutoEnter)
            .setSeamlessResizeEnabled(true)
            .apply { videoBounds(activity)?.let { setSourceRectHint(it) } }
            .build()
        runCatching { activity.setPictureInPictureParams(params) }
    }

    /** Called on the UI thread with the visible video bounds in window coordinates. */
    fun updateSourceBounds(activity: Activity, bounds: Rect) {
        if (bounds.isEmpty || sourceBounds[activity] == bounds) return
        sourceBounds[activity] = Rect(bounds)
        publishVideoGeometry(activity)
    }

    /** Android limits PiP aspect ratios to the range 1:2.39 through 2.39:1. */
    fun updateVideoSize(activity: Activity, width: Int, height: Int, pixelRatio: Float) {
        if (width <= 0 || height <= 0 || !pixelRatio.isFinite() || pixelRatio <= 0f) return
        val ratio = (width.toFloat() * pixelRatio / height).coerceIn(1f / 2.39f, 2.39f)
        val next = Rational((ratio * 10_000).roundToInt(), 10_000)
        if (videoRatios[activity] == next) return
        videoRatios[activity] = next
        publishVideoGeometry(activity)
    }

    fun clearVideoSize(activity: Activity) {
        val hadRatio = videoRatios.remove(activity) != null
        val hadBounds = sourceBounds.remove(activity) != null
        if (!hadRatio && !hadBounds) return
        publishVideoGeometry(activity)
    }

    private fun publishVideoGeometry(activity: Activity) {
        if (!isSupported(activity)) return
        val params = PictureInPictureParams.Builder().setAspectRatio(aspectRatio(activity))
            .apply {
                videoBounds(activity)?.let { setSourceRectHint(it) }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setAutoEnterEnabled(autoEnter[activity] == true)
                    setSeamlessResizeEnabled(true)
                }
            }.build()
        runCatching { activity.setPictureInPictureParams(params) }
    }
}
