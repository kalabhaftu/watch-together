package com.watch.app.feature.player

import okhttp3.HttpUrl.Companion.toHttpUrl

internal enum class BrowserSearchProvider(val label: String, val searchUrl: String) {
    DUCKDUCKGO("DuckDuckGo", "https://duckduckgo.com/"),
    GOOGLE("Google", "https://www.google.com/search"),
}

internal fun browserDestination(value: String, provider: BrowserSearchProvider): String? {
    val input = value.trim()
    if (input.isEmpty() || input.any { it.code < 32 || it.code == 127 }) return null
    if (Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE).containsMatchIn(input)) {
        return normalizeBrowserAddress(input)
    }
    if (Regex("^(?:[a-z0-9-]+\\.)+[a-z]{2,}(?:[/?#]|$)", RegexOption.IGNORE_CASE).containsMatchIn(input)) {
        return normalizeBrowserAddress("https://$input")
    }
    val search = provider.searchUrl.toHttpUrl().newBuilder().addQueryParameter("q", input).build()
    return normalizeBrowserAddress(search.toString())
}
