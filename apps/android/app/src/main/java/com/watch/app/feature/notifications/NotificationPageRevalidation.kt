package com.watch.app.feature.notifications

import com.watch.app.core.network.ApiException
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.sessionFingerprint
import kotlinx.serialization.SerializationException
import kotlinx.serialization.decodeFromString

/** Private pages live only in memory and are reused after an authorized, matching 304. */
private object NotificationPageCache {
    data class Entry(val tag: String, val page: ApiNotificationsPage, val sequence: Long)
    data class Request(val scope: String?, val epoch: Long, val sequence: Long, val entry: Entry?)

    private var scope: String? = null
    private var epoch = 0L
    private var sequence = 0L
    private val entries = LinkedHashMap<String, Entry>()

    @Synchronized
    fun begin(nextScope: String?, path: String): Request {
        if (scope != nextScope) {
            clear()
            scope = nextScope
        }
        return Request(scope, epoch, ++sequence, if (scope == null) null else entries[path])
    }

    @Synchronized
    fun current(request: Request) = request.epoch == epoch && request.scope == scope

    @Synchronized
    fun save(request: Request, path: String, tag: String?, page: ApiNotificationsPage) {
        if (!current(request) || request.scope == null || (entries[path]?.sequence ?: 0L) > request.sequence) return
        entries.remove(path)
        if (tag != null) entries[path] = Entry(tag, page, request.sequence)
        while (entries.size > 8) entries.remove(entries.keys.first())
    }

    @Synchronized
    fun clear() {
        epoch++
        entries.clear()
        scope = null
    }

    @Synchronized
    fun clearIfCurrent(request: Request) {
        if (current(request)) clear()
    }
}

private val notificationPageTag = Regex("\"n1\\.[0-9a-f]{64}\\.[0-9a-f]{64}\"")

internal suspend fun readConditionalNotifications(http: WatchHttpClient, path: String): ApiNotificationsPage {
    val origin = http.baseOrigin()
    val fingerprint = http.cookieJar.sessionFingerprint(origin)
    val request = NotificationPageCache.begin(fingerprint?.let { "$origin:$it" }, path)
    val headers = request.entry?.let { mapOf("If-None-Match" to it.tag) }.orEmpty()
    val (tag, page) = try {
        http.executeRaw("GET", path, null, headers) { response ->
            fun invalid(): Nothing = throw ApiException(502, "invalid_notifications", "The notifications service returned an unexpected response.")
            val tag = response.header("ETag")?.takeIf { notificationPageTag.matches(it) }
            if (response.code == 304) {
                val previous = request.entry ?: invalid()
                if (tag != previous.tag) invalid()
                return@executeRaw tag to previous.page
            }
            if (!response.isSuccessful) throw http.toApiException(response)
            val page = try {
                http.json.decodeFromString<ApiNotificationsPage>(response.body?.string().orEmpty())
            } catch (_: SerializationException) {
                invalid()
            } catch (_: IllegalArgumentException) {
                invalid()
            }
            if (page.page !in 1..100 || page.totalPages !in 0..100 || page.unreadCount < 0 || page.items.size > 20) invalid()
            tag to page
        }
    } catch (error: ApiException) {
        if (error.status in setOf(401, 403) || error.code == "invalid_notifications") {
            NotificationPageCache.clearIfCurrent(request)
        }
        throw error
    }
    if (http.baseOrigin() != origin || http.cookieJar.sessionFingerprint(origin) != fingerprint || !NotificationPageCache.current(request)) {
        throw ApiException(409, "notification_session_changed", "The account session changed. Refresh notifications.")
    }
    NotificationPageCache.save(request, path, tag, page)
    return page
}

/** Discard in-flight pages before and after writes, including uncertain network outcomes. */
internal suspend fun <T> mutateNotifications(action: suspend () -> T): T {
    NotificationPageCache.clear()
    return try { action() } finally { NotificationPageCache.clear() }
}
