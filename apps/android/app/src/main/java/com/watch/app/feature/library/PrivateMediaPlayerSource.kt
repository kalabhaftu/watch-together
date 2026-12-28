package com.watch.app.feature.library

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.watch.app.BuildConfig
import com.watch.app.core.network.WatchHttpClient
import com.watch.app.core.network.ApiVersionRoutes
import okhttp3.CookieJar
import okhttp3.HttpUrl.Companion.toHttpUrl
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Private media requests may only reach this asset on the configured API origin. */
@OptIn(UnstableApi::class)
internal fun createPrivateMediaPlayer(context: Context, http: WatchHttpClient, assetId: String): ExoPlayer {
    require(Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$").matches(assetId))
    val origin = BuildConfig.DEFAULT_API_ORIGIN.toHttpUrl()
    val prefix = "/media-library/${assetId.lowercase()}/"
    val versionedPrefix = ApiVersionRoutes.API_VERSION_PREFIX + prefix
    val client = http.streamingOkHttp.newBuilder()
        .cookieJar(CookieJar.NO_COOKIES)
        .readTimeout(0, TimeUnit.SECONDS)
        .addInterceptor { chain ->
            val request = chain.request()
            val target = request.url
            if (target.scheme != origin.scheme || target.host != origin.host || target.port != origin.port ||
                !(target.encodedPath.startsWith(prefix) || target.encodedPath.startsWith(versionedPrefix))) {
                throw IOException("Private media destination is not allowed.")
            }
            val builder = request.newBuilder().removeHeader("Cookie").removeHeader("Authorization")
            http.cookieJar.cookieHeaderFor(target)?.let { builder.header("Cookie", it) }
            chain.proceed(builder.build())
        }
        .build()
    val sources = OkHttpDataSource.Factory(client)
    return ExoPlayer.Builder(context.applicationContext)
        .setMediaSourceFactory(DefaultMediaSourceFactory(context.applicationContext).setDataSourceFactory(sources))
        .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), true)
        .setHandleAudioBecomingNoisy(true)
        .build()
}
