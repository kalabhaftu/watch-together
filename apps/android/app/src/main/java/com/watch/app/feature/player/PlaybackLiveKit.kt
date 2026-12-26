package com.watch.app.feature.player

import android.content.Context
import io.livekit.android.LiveKit
import io.livekit.android.LiveKitOverrides
import io.livekit.android.AudioOptions
import io.livekit.android.audio.NoAudioHandler
import io.livekit.android.room.Room

/** Playback connections must not change the call's communication routing. */
internal fun createPlaybackLiveKit(context: Context): Room = LiveKit.create(
    appContext = context.applicationContext,
    overrides = LiveKitOverrides(audioOptions = AudioOptions(audioHandler = NoAudioHandler())),
)
