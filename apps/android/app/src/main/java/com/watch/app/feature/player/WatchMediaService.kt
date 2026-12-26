package com.watch.app.feature.player

import android.content.Intent
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

@OptIn(UnstableApi::class)
class WatchMediaService : MediaSessionService() {
    private var mediaSession: MediaSession? = null
    private var binding: RoomMediaSessionBinding.Binding? = null

    private val sessionCallback = object : MediaSession.Callback {
        override fun onConnect(
            session: MediaSession,
            controller: MediaSession.ControllerInfo,
        ): MediaSession.ConnectionResult {
            if (!controller.isTrusted && controller.packageName != packageName) {
                return MediaSession.ConnectionResult.reject()
            }
            return super.onConnect(session, controller)
        }
    }

    private fun updateSession(): MediaSession? {
        val next = RoomMediaSessionBinding.current
        if (binding !== next) {
            mediaSession?.release()
            mediaSession = next?.let { MediaSession.Builder(this, it.player).setCallback(sessionCallback).build() }
            binding = next
        }
        return mediaSession
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (updateSession() == null) {
            stopSelf(startId)
            return START_NOT_STICKY
        }
        return super.onStartCommand(intent, flags, startId)
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = updateSession()

    override fun onTaskRemoved(rootIntent: Intent?) {
        val p = binding?.player
        if (p == null || !p.playWhenReady || p.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        mediaSession?.release()
        mediaSession = null
        binding = null
        super.onDestroy()
    }
}
