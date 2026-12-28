package com.watch.app.core.contracts

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName

@Serializable
data class SharedBrowserSession(
    val id: String,
    val roomId: String,
    val status: String,
    val controllerUserId: String? = null,
    val revision: Int,
    val startedAt: String? = null,
    val expiresAt: String,
)

@Serializable
data class SharedBrowserSessionResponse(
    val session: SharedBrowserSession? = null,
)

@Serializable
data class SharedBrowserStartRequest(
    val requestId: String,
    val screen: SharedBrowserScreenPreset? = null,
    val durationSeconds: Int? = null,
    val cloudProfileId: String? = null,
)

@Serializable
data class SharedBrowserCloudProfile(val id: String, val label: String) {
    fun isValid() = Regex("[a-z][a-z0-9-]{0,31}").matches(id) && label.length in 1..64 &&
        label.trim() == label && label.none { it.code < 32 || it.code == 127 }
}

@Serializable
data class SharedBrowserCloudProfiles(val profiles: List<SharedBrowserCloudProfile>) {
    fun isValid() = profiles.size <= 8 && profiles.all { it.isValid() } && profiles.map { it.id }.distinct().size == profiles.size
}

@Serializable
data class SharedBrowserScreenPresets(val screenPresets: List<SharedBrowserScreenPreset>) {
    fun isValid() = screenPresets.isNotEmpty() && screenPresets.size <= SharedBrowserScreenPreset.entries.size &&
        screenPresets.zipWithNext().all { (a, b) -> a.ordinal < b.ordinal }
}

@Serializable
data class SharedBrowserOptions(
    val defaultDurationSeconds: Int,
    val maximumDurationSeconds: Int,
    val minimumDurationSeconds: Int? = null,
) {
    fun isValid(): Boolean = defaultDurationSeconds >= 1 &&
        maximumDurationSeconds in defaultDurationSeconds..86_400 &&
        minimumDurationSeconds == if (maximumDurationSeconds < 60) null else 60
}

@Serializable
enum class SharedBrowserScreenPreset {
    @SerialName("960x540@15") LOW_BANDWIDTH,
    @SerialName("1280x720@30") HD,
    @SerialName("1920x1080@30") FULL_HD,
}

@Serializable
data class SharedBrowserControllerRequest(
    val targetUserId: String? = null,
    val expectedRevision: Int,
)

@Serializable
data class SharedBrowserJoinResponse(
    val gatewayPath: String,
    val expiresAt: String,
)
