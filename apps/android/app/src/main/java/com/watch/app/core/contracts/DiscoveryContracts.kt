package com.watch.app.core.contracts

import kotlinx.serialization.Serializable

@Serializable
data class DiscoveryGenre(
    val id: Int,
    val name: String,
)

@Serializable
data class DiscoveryGenresResponse(
    val available: Boolean = false,
    val genres: List<DiscoveryGenre> = emptyList(),
)

@Serializable
data class DiscoveryItem(
    val id: Int,
    val mediaType: String,
    val title: String,
    val overview: String = "",
    val posterUrl: String? = null,
    val backdropUrl: String? = null,
    val releaseDate: String? = null,
    val genreIds: List<Int> = emptyList(),
    val rating: Double? = null,
    val voteCount: Int = 0,
)

@Serializable
data class DiscoveryPageResponse(
    val available: Boolean = false,
    val page: Int = 1,
    val totalPages: Int = 1,
    val results: List<DiscoveryItem> = emptyList(),
)

@Serializable
data class DiscoveryCastMember(
    val id: Int,
    val name: String,
    val character: String? = null,
    val profileUrl: String? = null,
)

@Serializable
data class DiscoveryTrailer(
    val name: String,
    val key: String,
)

@Serializable
data class DiscoveryDetail(
    val id: Int,
    val mediaType: String,
    val title: String,
    val overview: String = "",
    val posterUrl: String? = null,
    val backdropUrl: String? = null,
    val releaseDate: String? = null,
    val genreIds: List<Int> = emptyList(),
    val rating: Double? = null,
    val voteCount: Int = 0,
    val genres: List<DiscoveryGenre> = emptyList(),
    val cast: List<DiscoveryCastMember> = emptyList(),
    val trailer: DiscoveryTrailer? = null,
    val runtimeMinutes: Int? = null,
    val seasons: Int? = null,
    val episodeRuntimeMinutes: Int? = null,
)

@Serializable
data class DiscoveryDetailResponse(
    val available: Boolean = false,
    val media: DiscoveryDetail? = null,
)
