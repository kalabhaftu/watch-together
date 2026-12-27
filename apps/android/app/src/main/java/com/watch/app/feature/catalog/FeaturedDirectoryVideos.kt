package com.watch.app.feature.catalog

// Public Archive MP4 metadata and broadcaster HLS links. Availability can change.
private val featuredFilms = listOf(
    Triple("his_girl_friday", "His Girl Friday", "1940") to "his_girl_friday.mp4",
    Triple("JungleBook", "Jungle Book", "1942") to "Jungle_Book.mp4",
    Triple("reefer_madness1938", "Reefer Madness", "1936") to "reefer_madness1938.mp4",
    Triple("Sita_Sings_the_Blues", "Sita Sings the Blues", "2008") to "SITA_SINGS_MOVIE_ONLY.mp4",
).map { (film, file) ->
    DirectoryVideo(film.first, film.second, film.third, url = "https://archive.org/download/${film.first}/$file")
}

internal fun featuredDirectoryVideos(provider: VideoDirectoryProvider, query: String, page: Int): List<DirectoryVideo> {
    if (provider == VideoDirectoryProvider.IPTV) return listOf(
        DirectoryVideo("france24-en", "France 24 English", "News", url =
            "https://live.france24.com/hls/live/2037218/F24_EN_HI_HLS/master_5000.m3u8"),
        DirectoryVideo("dw-news", "DW News", "News", url =
            "https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8"),
    )
    return if (page == 1) featuredFilms.filter { it.title.contains(query.trim(), ignoreCase = true) } else emptyList()
}
