package com.watch.app.feature.catalog

enum class CatalogSource { LINK, FILE, LIBRARY }

internal data class CatalogSite(val name: String, val url: String)

internal val streamingSites = listOf(
    CatalogSite("Netflix", "https://www.netflix.com/"), CatalogSite("Tubi", "https://tubitv.com/"),
    CatalogSite("Prime Video", "https://www.primevideo.com/"), CatalogSite("Disney+", "https://www.disneyplus.com/"),
    CatalogSite("Crunchyroll", "https://www.crunchyroll.com/"), CatalogSite("Twitch", "https://www.twitch.tv/"),
    CatalogSite("Internet Archive", "https://archive.org/details/movies"), CatalogSite("Spotify", "https://open.spotify.com/"),
    CatalogSite("Podcasts", "https://podcasts.apple.com/"), CatalogSite("Max", "https://www.max.com/"),
    CatalogSite("TikTok", "https://www.tiktok.com/"), CatalogSite("Peacock", "https://www.peacocktv.com/"),
    CatalogSite("Hulu", "https://www.hulu.com/"), CatalogSite("Apple TV", "https://tv.apple.com/"),
)

internal val newsSites = listOf(
    CatalogSite("The Guardian", "https://www.theguardian.com/"), CatalogSite("BBC News", "https://www.bbc.com/news"),
    CatalogSite("Reuters", "https://www.reuters.com/"), CatalogSite("CBS News", "https://www.cbsnews.com/"),
    CatalogSite("CNN", "https://www.cnn.com/"), CatalogSite("NBC News", "https://www.nbcnews.com/"),
    CatalogSite("Associated Press", "https://apnews.com/"),
)

internal data class CatalogActivity(val kind: String, val name: String, val category: String)

internal val catalogActivities = listOf(
    CatalogActivity("chess", "Chess", "Games"), CatalogActivity("pool", "Pool", "Games"),
    CatalogActivity("color-cards", "Color cards", "Games"), CatalogActivity("holdem", "Texas hold’em", "Games"),
    CatalogActivity("table-tennis", "Table tennis", "Games"), CatalogActivity("draw-battle", "Draw battle", "Games"),
    CatalogActivity("word", "Word game", "Games"), CatalogActivity("retro-party", "Retro party", "Games"),
    CatalogActivity("party-cards", "Party cards", "Games"), CatalogActivity("lawn-bowls", "Lawn bowls", "Games"),
    CatalogActivity("shuffleboard", "Shuffleboard", "Games"), CatalogActivity("cornhole", "Cornhole", "Games"),
    CatalogActivity("mini-golf", "Mini golf", "Games"), CatalogActivity("cosmic-kart", "Cosmic Kart", "Games"),
    CatalogActivity("blast-arena", "Blast Arena", "Games"), CatalogActivity("piano", "Shared piano", "Activities"),
    CatalogActivity("whiteboard", "Whiteboard", "Activities"), CatalogActivity("web-view", "Shared link", "Activities"),
)
