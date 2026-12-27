package com.watch.app.feature.player

internal object PlaybackRateOptions {
    private val standard = listOf(0.5, 0.75, 1.0, 1.25, 1.5, 2.0)

    fun parseYouTube(value: String): List<Double> = if (value.length > 256) emptyList() else
        value.split(',').mapNotNull { it.toDoubleOrNull() }
            .filter { it.isFinite() && it in 0.25..2.0 }.distinct().sorted().take(20)

    fun forPlayer(isYouTube: Boolean, youtubeRates: List<Double>?, current: Double): List<Double> {
        val rates = if (isYouTube) youtubeRates?.takeIf { it.isNotEmpty() } ?: return emptyList() else standard
        return (rates + listOf(current).filter { it.isFinite() && it in 0.25..2.0 }).distinct().sorted()
    }

    fun label(rate: Double): String = rate.toString().removeSuffix(".0") + "×"
}
