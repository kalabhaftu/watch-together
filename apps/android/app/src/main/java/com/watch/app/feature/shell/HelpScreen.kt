package com.watch.app.feature.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.watch.app.core.design.WatchColors
import com.watch.app.core.design.WatchIcon
import com.watch.app.core.design.WatchIcons
import com.watch.app.core.design.WatchSecondaryButton
import com.watch.app.core.design.WatchSurfaceCard
import com.watch.app.core.design.WatchTokens

@Composable
fun HelpScreen(onBack: () -> Unit, onNavigate: (WatchRoute) -> Unit) {
    Scaffold(containerColor = WatchTokens.colorBackground) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IconButton(onClick = onBack) { WatchIcon(WatchIcons.ArrowLeft01, "Back") }
                Text("Help and FAQ", style = MaterialTheme.typography.headlineLarge)
            }
            Text("Find guidance for joining a room, watching together and managing room access.", color = WatchColors.textSecondary)
            helpTopics.forEach { topic -> HelpTopicCard(topic, onNavigate) }
        }
    }
}

@Composable
private fun HelpTopicCard(topic: HelpTopic, onNavigate: (WatchRoute) -> Unit) {
    WatchSurfaceCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(topic.title, style = MaterialTheme.typography.titleLarge)
            topic.questions.forEach { (question, answer) ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(question, style = MaterialTheme.typography.titleSmall, color = WatchTokens.colorTextPrimary)
                    Text(answer, style = MaterialTheme.typography.bodyMedium, color = WatchColors.textSecondary)
                }
            }
            val destination = topic.destination
            val label = topic.destinationLabel
            if (destination != null && label != null) {
                WatchSecondaryButton(text = label, onClick = { onNavigate(destination) }, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}
