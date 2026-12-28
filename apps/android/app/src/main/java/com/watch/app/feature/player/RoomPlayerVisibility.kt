package com.watch.app.feature.player

import androidx.compose.runtime.staticCompositionLocalOf

/** Native views use this to hide their surfaces while another stage is shown. */
internal val LocalRoomPlayerVisible = staticCompositionLocalOf { true }
