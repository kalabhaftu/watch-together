package com.watch.app.feature.call

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.watch.app.MainActivity
import com.watch.app.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeout

class ScreenShareService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            val notification = buildNotification()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val serviceTypes = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && intent?.getBooleanExtra(EXTRA_AUDIO, false) == true)
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0)
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    serviceTypes,
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            readiness.value = Readiness.READY
        } catch (e: RuntimeException) {
            readiness.value = Readiness.FAILED
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        if (readiness.value != Readiness.FAILED) readiness.value = Readiness.IDLE
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    private fun ensureChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Screen sharing",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Active while sharing your screen in a Watch room."
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_watch_mark)
            .setContentTitle("Screen capture active in Watch")
            .setContentText("Your screen preview or room share is active.")
            .setOngoing(true)
            .setContentIntent(openApp)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "watch_screen_share"
        private const val NOTIFICATION_ID = 4102
        private const val EXTRA_AUDIO = "screen_share_audio"
        private enum class Readiness { IDLE, STARTING, READY, FAILED }
        private val readiness = MutableStateFlow(Readiness.IDLE)

        /** Wait for foreground promotion before LiveKit obtains the projection token. */
        suspend fun start(context: Context, includeAudio: Boolean) {
            if (readiness.value == Readiness.READY) return
            if (readiness.value != Readiness.STARTING) {
                readiness.value = Readiness.STARTING
                try {
                    context.startForegroundService(
                        Intent(context, ScreenShareService::class.java).putExtra(EXTRA_AUDIO, includeAudio),
                    )
                } catch (e: RuntimeException) {
                    readiness.value = Readiness.FAILED
                    throw e
                }
            }
            val result = withTimeout(5_000) {
                readiness.first { it == Readiness.READY || it == Readiness.FAILED }
            }
            check(result == Readiness.READY) { "Could not start screen-sharing foreground service." }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, ScreenShareService::class.java))
        }
    }
}
