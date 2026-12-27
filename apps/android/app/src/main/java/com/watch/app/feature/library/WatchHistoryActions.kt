package com.watch.app.feature.library

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.watch.app.BuildConfig
import java.net.URI

private val assetIdPattern = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)

internal fun privateMediaHistoryAssetId(sourceUrl: String): String? = runCatching {
    val source = URI(sourceUrl)
    val origin = URI(BuildConfig.WEB_ORIGIN)
    if (!source.scheme.equals(origin.scheme, true) || !source.host.equals(origin.host, true) ||
        source.port != origin.port || source.rawUserInfo != null || source.rawQuery != null || source.rawFragment != null) return null
    val prefix = "/media-library/playback/"
    val path = source.rawPath ?: return null
    if (!path.startsWith(prefix)) return null
    path.removePrefix(prefix).takeIf { assetIdPattern.matches(it) }?.lowercase()
}.getOrNull()

internal fun openExternalHistorySource(context: Context, sourceUrl: String): Boolean = runCatching {
    val source = URI(sourceUrl)
    if (!source.scheme.equals("https", true) || source.host.isNullOrBlank() || source.rawUserInfo != null) return false
    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(sourceUrl)).addCategory(Intent.CATEGORY_BROWSABLE))
    true
}.getOrDefault(false)

internal fun historyResumePosition(positionMs: Long, durationMs: Long): Long =
    if (durationMs > 0 && positionMs >= durationMs - 1_000) 0L else positionMs.coerceAtLeast(0L)
