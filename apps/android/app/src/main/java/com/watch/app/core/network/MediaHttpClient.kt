package com.watch.app.core.network

import kotlinx.coroutines.runBlocking
import okhttp3.CookieJar
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient

/**
 * Media URLs and manifest segments may point to arbitrary hosts. Only the configured API's
 * protected room-media routes may receive Watch cookies.
 */
internal fun createMediaHttpClient(
    base: OkHttpClient,
    config: ServerConfigStore,
    cookies: EncryptedCookieJar,
): OkHttpClient = base.newBuilder()
    .cookieJar(CookieJar.NO_COOKIES)
    .followRedirects(false)
    .followSslRedirects(false)
    .addInterceptor { chain ->
        val request = chain.request()
        val target = request.url
        val builder = request.newBuilder().removeHeader("Cookie")
        if (isProtectedRoomHlsPath(target.encodedPath) || target.encodedPath.startsWith("/room-media/") ||
            target.encodedPath.startsWith("${ApiVersionRoutes.API_VERSION_PREFIX}/room-media/")) {
            val origin = runCatching { runBlocking { config.currentOrigin() }.toHttpUrlOrNull() }.getOrNull()
            if (origin != null && target.scheme == origin.scheme && target.host == origin.host && target.port == origin.port) {
                cookies.cookieHeaderFor(target)?.let { builder.header("Cookie", it) }
            }
        }
        chain.proceed(builder.build())
    }
    .build()
