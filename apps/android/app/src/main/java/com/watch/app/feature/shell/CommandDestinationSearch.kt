package com.watch.app.feature.shell

import java.util.Locale

private val commandSearchSeparators = Regex("[^\\p{L}\\p{N}]+")

internal fun searchCommandDestinations(
    destinations: List<CommandDestination>,
    query: String,
): List<CommandDestination> {
    val words = query.lowercase(Locale.ROOT).split(commandSearchSeparators).filter(String::isNotBlank)
    if (words.isEmpty()) return destinations

    return destinations.mapNotNull { destination ->
        val label = destination.label.lowercase(Locale.ROOT)
        val terms = "$label ${destination.keywords.lowercase(Locale.ROOT)}"
            .split(commandSearchSeparators)
            .filter(String::isNotBlank)
        if (!words.all { word -> terms.any { word in it } }) return@mapNotNull null
        val labelWords = label.split(commandSearchSeparators)
        val score = words.sumOf { word ->
            when {
                labelWords.any { it.startsWith(word) } -> 2
                labelWords.any { word in it } -> 1
                else -> 0
            }
        }
        destination to score
    }.sortedByDescending { it.second }.map { it.first }
}
