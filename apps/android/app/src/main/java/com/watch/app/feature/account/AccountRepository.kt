package com.watch.app.feature.account

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import com.watch.app.core.contracts.AccountDeletionRequest
import com.watch.app.core.contracts.AccountSessionsResponse
import com.watch.app.core.contracts.AccountSettings
import com.watch.app.core.contracts.AccountSettingsResponse
import com.watch.app.core.contracts.EmailChangeConfirmRequest
import com.watch.app.core.contracts.GenericMessageResponse
import com.watch.app.core.contracts.GuestClearRequest
import com.watch.app.core.contracts.GuestUpgradeRequest
import com.watch.app.core.contracts.PublicUser
import com.watch.app.core.contracts.RevokeOtherSessionsRequest
import com.watch.app.core.contracts.RevokeSessionByIdRequest
import com.watch.app.core.contracts.UserResponse
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.offline.MessageOutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

private const val MAX_PROFILE_PHOTO_DIM = 512
private const val MAX_PROFILE_PHOTO_BYTES = 512 * 1024

@Serializable
private data class ApiProfilePatchRequest(
    val username: String? = null,
    val displayName: String? = null,
)

@Serializable
private data class ApiEmailChangeRequest(
    val email: String,
    val currentPassword: String,
)

@Serializable
private data class PhotoSavedResponse(
    val saved: Boolean = true,
)

@Serializable
private data class PhotoRemovedResponse(
    val removed: Boolean = true,
)

@Serializable
data class AdminOverviewData(
    val roomCount: Long = 0,
    val runningBrowserSessions: Long = 0,
    val storedMediaBytes: Long = 0,
)

@Serializable
data class ReportEscalationItem(
    val reportId: String,
    val roomId: String,
    val reason: String,
    val note: String,
    val createdAt: String,
)

@Serializable
data class ReportEscalationPageData(
    val items: List<ReportEscalationItem> = emptyList(),
    val nextCursor: String? = null,
)

@Serializable
private data class EscalationDecisionBody(
    val status: String,
)

@Serializable
data class ReportEscalationResultData(
    val reportId: String,
    val status: String,
)

class AccountRepository(
    private val http: WatchHttpClient,
    private val outboxStore: MessageOutboxStore,
) {
    suspend fun profilePhotoUrl(userId: String): String =
        http.url("/profile-photos/${userId.lowercase()}")

    suspend fun getSettings(): AccountSettings =
        http.get<AccountSettingsResponse>("/auth/settings").settings

    suspend fun updateProfile(username: String?, displayName: String?): PublicUser {
        val body = ApiProfilePatchRequest(
            username = username?.trim()?.lowercase()?.takeIf { it.isNotEmpty() },
            displayName = displayName?.trim()?.takeIf { it.isNotEmpty() },
        )
        return http.patchJson<ApiProfilePatchRequest, UserResponse>("/auth/profile", body).user
    }

    suspend fun updateSettings(
        showPresenceToFriends: Boolean? = null,
        customStatus: String? = null,
        clearCustomStatus: Boolean = false,
        dataSaverMode: String? = null,
        youtubeControlsMode: String? = null,
    ): AccountSettings {
        val jsonObject = buildJsonObject {
            if (showPresenceToFriends != null) put("showPresenceToFriends", JsonPrimitive(showPresenceToFriends))
            if (clearCustomStatus) {
                put("customStatus", JsonNull)
            } else if (customStatus != null) {
                val trimmed = customStatus.trim()
                if (trimmed.isEmpty()) put("customStatus", JsonNull)
                else put("customStatus", JsonPrimitive(trimmed))
            }
            if (dataSaverMode != null) put("dataSaverMode", JsonPrimitive(dataSaverMode))
            if (youtubeControlsMode != null) put("youtubeControlsMode", JsonPrimitive(youtubeControlsMode))
        }
        val payload = http.json.encodeToString(jsonObject)
        return http.request<AccountSettingsResponse>(
            method = "PATCH",
            path = "/auth/settings",
            body = payload.toRequestBody(WatchHttpClient.JSON_MEDIA_TYPE),
        ).settings
    }

    suspend fun uploadProfilePhoto(context: Context, uri: Uri) {
        val pngBytes = encodeScaledStaticPng(context, uri)
        http.uploadBytes<PhotoSavedResponse>(
            method = "PUT",
            path = "/profile-photos/me",
            bytes = pngBytes,
        )
    }

    suspend fun removeProfilePhoto() {
        http.delete<PhotoRemovedResponse>("/profile-photos/me")
    }

    suspend fun upgradeGuest(email: String, password: String): PublicUser =
        http.patchJson<GuestUpgradeRequest, UserResponse>(
            "/auth/guest",
            GuestUpgradeRequest(email = email.trim(), password = password),
        ).user

    suspend fun clearGuest(accountId: String) {
        val normalized = accountId.lowercase()
        val payload = http.json.encodeToString(GuestClearRequest(accountId = normalized))
        http.deleteJsonNoContent("/auth/guest", payload)
        http.cookieJar.clearAll()
        outboxStore.clearForAccount(normalized)
    }

    suspend fun listSessions(): AccountSessionsResponse =
        http.get("/auth/sessions")

    suspend fun revokeSession(sessionId: String) {
        http.patchJson<RevokeSessionByIdRequest, Unit>(
            "/auth/sessions",
            RevokeSessionByIdRequest(sessionId = sessionId.lowercase()),
        )
    }

    suspend fun revokeOtherSessions() {
        http.patchJson<RevokeOtherSessionsRequest, Unit>(
            "/auth/sessions",
            RevokeOtherSessionsRequest(revokeOtherSessions = true),
        )
    }

    suspend fun requestEmailChange(newEmail: String, currentPassword: String): GenericMessageResponse =
        http.postJson(
            "/auth/email-change/request",
            ApiEmailChangeRequest(email = newEmail.trim(), currentPassword = currentPassword),
        )

    suspend fun confirmEmailChange(token: String): PublicUser =
        http.postJson<EmailChangeConfirmRequest, UserResponse>(
            "/auth/email-change/confirm",
            EmailChangeConfirmRequest(token = token.trim()),
        ).user

    suspend fun exportAccountJson(): String =
        http.get("/auth/export/v6")

    suspend fun deleteAccount(accountId: String, currentPassword: String) {
        val payload = http.json.encodeToString(
            AccountDeletionRequest(currentPassword = currentPassword, confirmation = "DELETE"),
        )
        http.deleteJsonNoContent("/auth/account", payload)
        http.cookieJar.clearAll()
        outboxStore.clearForAccount(accountId.lowercase())
    }

    suspend fun getAdminOverview(): AdminOverviewData =
        http.get("/admin/overview")

    suspend fun listReportEscalations(
        cursor: String? = null,
        limit: Int = 20,
    ): ReportEscalationPageData {
        val bounded = limit.coerceIn(1, 50)
        val qs = buildString {
            append("?limit=").append(bounded)
            if (!cursor.isNullOrBlank()) append("&cursor=").append(cursor.lowercase())
        }
        return http.get("/admin/report-escalations$qs")
    }

    suspend fun reviewReportEscalation(reportId: String, status: String): ReportEscalationResultData =
        http.patchJson(
            "/admin/report-escalations/${reportId.lowercase()}",
            EscalationDecisionBody(status = status),
        )

    private suspend fun encodeScaledStaticPng(context: Context, uri: Uri): ByteArray = withContext(Dispatchers.IO) {
        val decoded = decodeBitmap(context, uri)
            ?: throw IllegalArgumentException("Unable to decode the selected image.")
        try {
            var current = scaleWithin(decoded, MAX_PROFILE_PHOTO_DIM)
            var bytes = compressPng(current)
            var maxDim = max(current.width, current.height)
            while (bytes.size > MAX_PROFILE_PHOTO_BYTES && maxDim > 64) {
                val nextDim = (maxDim * 0.78f).roundToInt().coerceAtLeast(64)
                val nextBitmap = scaleWithin(decoded, nextDim)
                if (current !== decoded && current !== nextBitmap) current.recycle()
                current = nextBitmap
                bytes = compressPng(current)
                maxDim = nextDim
            }
            if (current !== decoded) current.recycle()
            if (bytes.size > MAX_PROFILE_PHOTO_BYTES) {
                throw IllegalArgumentException("Profile photo still exceeds the 512 KiB limit after resizing.")
            }
            bytes
        } finally {
            decoded.recycle()
        }
    }

    private fun decodeBitmap(context: Context, uri: Uri): Bitmap? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val source = ImageDecoder.createSource(context.contentResolver, uri)
            ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                val w = info.size.width
                val h = info.size.height
                val largest = max(w, h)
                if (largest > MAX_PROFILE_PHOTO_DIM) {
                    val scale = MAX_PROFILE_PHOTO_DIM.toFloat() / largest.toFloat()
                    decoder.setTargetSize((w * scale).roundToInt().coerceAtLeast(1), (h * scale).roundToInt().coerceAtLeast(1))
                }
            }
        } else {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            val sample = calculateInSampleSize(bounds.outWidth, bounds.outHeight, MAX_PROFILE_PHOTO_DIM)
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        }
    }

    private fun scaleWithin(bitmap: Bitmap, maxDim: Int): Bitmap {
        val w = bitmap.width
        val h = bitmap.height
        val largest = max(w, h)
        if (largest <= maxDim) return bitmap
        val ratio = maxDim.toFloat() / largest.toFloat()
        val targetW = (w * ratio).roundToInt().coerceAtLeast(1)
        val targetH = (h * ratio).roundToInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)
    }

    private fun compressPng(bitmap: Bitmap): ByteArray {
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        return out.toByteArray()
    }

    private fun calculateInSampleSize(width: Int, height: Int, reqSize: Int): Int {
        var inSampleSize = 1
        while ((width / inSampleSize) > reqSize * 2 || (height / inSampleSize) > reqSize * 2) {
            inSampleSize *= 2
        }
        return inSampleSize
    }
}
