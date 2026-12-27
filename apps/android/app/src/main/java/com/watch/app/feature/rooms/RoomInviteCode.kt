package com.watch.app.feature.rooms

import java.net.URI

internal fun roomInviteCode(link: String): String? {
    val uri = try { URI(link) } catch (_: Exception) { return null }
    if (uri.path != "/join" || uri.rawQuery != null || uri.userInfo != null) return null
    val token = uri.rawFragment?.removePrefix("invite=") ?: return null
    return token.takeIf { it.matches(Regex("^(?:[A-Za-z0-9_-]{12}|[A-Za-z0-9_-]{21}[AQgw]|[A-Za-z0-9_-]{43})$")) }
}
