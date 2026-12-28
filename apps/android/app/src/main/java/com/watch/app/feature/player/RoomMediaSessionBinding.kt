package com.watch.app.feature.player

import android.content.Context
import android.content.Intent
import androidx.annotation.OptIn
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi

/** Connects the service to the room's actual player and routes external controls through room authorization. */
@OptIn(UnstableApi::class)
internal object RoomMediaSessionBinding {
    class Binding(val player: Player)

    @Volatile
    var current: Binding? = null
        private set

    fun attach(player: Player, onPlay: () -> Unit, onPause: () -> Unit, onSeek: (Long) -> Unit): Binding {
        val routed = object : ForwardingPlayer(player) {
            override fun play() = onPlay()
            override fun pause() = onPause()
            override fun setPlayWhenReady(playWhenReady: Boolean) = if (playWhenReady) onPlay() else onPause()
            override fun seekTo(positionMs: Long) = onSeek(positionMs.coerceAtLeast(0))
            override fun seekTo(mediaItemIndex: Int, positionMs: Long) {
                if (mediaItemIndex == currentMediaItemIndex) onSeek(positionMs.coerceAtLeast(0))
            }

            override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands().buildUpon()
                .remove(Player.COMMAND_SET_MEDIA_ITEM)
                .remove(Player.COMMAND_CHANGE_MEDIA_ITEMS)
                .remove(Player.COMMAND_STOP)
                .remove(Player.COMMAND_SEEK_TO_DEFAULT_POSITION)
                .remove(Player.COMMAND_SEEK_TO_NEXT)
                .remove(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                .remove(Player.COMMAND_SEEK_TO_PREVIOUS)
                .remove(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                .remove(Player.COMMAND_SEEK_BACK)
                .remove(Player.COMMAND_SEEK_FORWARD)
                .remove(Player.COMMAND_SET_SPEED_AND_PITCH)
                .remove(Player.COMMAND_SET_REPEAT_MODE)
                .remove(Player.COMMAND_SET_SHUFFLE_MODE)
                .remove(Player.COMMAND_SET_TRACK_SELECTION_PARAMETERS)
                .build()
        }
        return Binding(routed).also { current = it }
    }

    fun start(context: Context, binding: Binding) {
        if (current === binding) context.startService(Intent(context, WatchMediaService::class.java))
    }

    fun detach(context: Context, binding: Binding) {
        if (current === binding) {
            current = null
            context.stopService(Intent(context, WatchMediaService::class.java))
        }
    }

    fun stop(context: Context, binding: Binding) {
        if (current === binding) context.stopService(Intent(context, WatchMediaService::class.java))
    }
}
