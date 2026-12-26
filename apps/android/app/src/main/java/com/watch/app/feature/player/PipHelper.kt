package com.watch.app.feature.player

import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.os.Build
import android.util.Rational

object PipHelper {
    fun isSupported(activity: Activity): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
    }

    fun enterPip(activity: Activity, aspectWidth: Int = 16, aspectHeight: Int = 9): Boolean {
        if (!isSupported(activity)) return false
        val ratio = Rational(aspectWidth.coerceAtLeast(1), aspectHeight.coerceAtLeast(1))
        val params = PictureInPictureParams.Builder()
            .setAspectRatio(ratio)
            .apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setAutoEnterEnabled(true)
                }
            }
            .build()
        return runCatching { activity.enterPictureInPictureMode(params) }.getOrDefault(false)
    }

    fun updateAutoEnter(activity: Activity, shouldAutoEnter: Boolean) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !isSupported(activity)) return
        val params = PictureInPictureParams.Builder()
            .setAspectRatio(Rational(16, 9))
            .setAutoEnterEnabled(shouldAutoEnter)
            .build()
        runCatching { activity.setPictureInPictureParams(params) }
    }
}
