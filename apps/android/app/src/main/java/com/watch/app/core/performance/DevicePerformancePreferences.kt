package com.watch.app.core.performance

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf

/** Device-local preferences, independent of the signed-in account. */
class DevicePerformancePreferences(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences("device_performance", Context.MODE_PRIVATE)

    var lowMemoryMode by mutableStateOf(preferences.getBoolean("low_memory", false))
        private set

    fun updateLowMemoryMode(enabled: Boolean) {
        lowMemoryMode = enabled
        preferences.edit().putBoolean("low_memory", enabled).apply()
    }
}

val LocalDevicePerformancePreferences = staticCompositionLocalOf<DevicePerformancePreferences> {
    error("Device performance preferences were not provided.")
}
