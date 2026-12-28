package com.watch.app.feature.account

import kotlinx.serialization.Serializable

@Serializable
internal data class DiscoveryPrivacy(val findableByUsername: Boolean)

@Serializable
internal data class DiscoveryPrivacyResponse(val discoveryPrivacy: DiscoveryPrivacy)
