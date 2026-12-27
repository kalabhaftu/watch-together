package com.watch.app.feature.chat

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import com.watch.app.core.design.WatchTokens
import java.net.URI

private val httpsLinks = Regex("""https://[^\s<>"'\x60]+""", RegexOption.IGNORE_CASE)

/** Renders explicit HTTPS links without fetching previews or opening anything until tapped. */
@Composable
fun MessageLinkedText(content: String, style: TextStyle, color: Color = Color.Unspecified) {
    val text = remember(content) {
        buildAnnotatedString {
            var end = 0
            for (match in httpsLinks.findAll(content)) {
                val start = match.range.first
                if (start > 0 && (content[start - 1].isLetterOrDigit() || content[start - 1] == '_')) continue
                var label = match.value.trimEnd('.', ',', '!', '?', ';', ':')
                while (label.endsWith(')') && label.count { it == ')' } > label.count { it == '(' }) {
                    label = label.dropLast(1)
                }
                if (!isSafeMessageLink(label)) continue
                append(content.substring(end, start))
                withLink(
                    LinkAnnotation.Url(
                        url = label,
                        styles = TextLinkStyles(
                            style = SpanStyle(color = WatchTokens.colorTextPrimary, textDecoration = TextDecoration.Underline),
                        ),
                    ),
                ) { append(label) }
                end = start + label.length
            }
            append(content.substring(end))
        }
    }
    Text(text = text, style = style, color = color)
}

private fun isSafeMessageLink(label: String): Boolean {
    if (label.length > 2048 || label.any { it == '\\' || it.code < 0x20 || it.code == 0x7f }) return false
    val uri = runCatching { URI(label) }.getOrNull() ?: return false
    return uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank() &&
        uri.rawUserInfo == null && uri.port <= 65535
}
