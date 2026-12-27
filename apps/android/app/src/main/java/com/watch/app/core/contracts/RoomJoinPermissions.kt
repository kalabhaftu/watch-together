package com.watch.app.core.contracts

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

@Serializable
data class RoomJoinPermissions(val friendsOnly: Boolean, val canManage: Boolean)

@Serializable
data class UpdateRoomJoinPermissionsRequest(val friendsOnly: Boolean)

/** Match the shared room-join-permissions wire contract. */
internal fun readRoomJoinPermissions(value: JsonObject): RoomJoinPermissions {
    require(value.keys == setOf("friendsOnly", "canManage")) { "Invalid room join settings." }
    fun boolean(name: String): Boolean {
        val primitive = value[name] as? JsonPrimitive
        return primitive?.takeUnless { it.isString }?.booleanOrNull
            ?: throw IllegalArgumentException("Invalid room join settings.")
    }
    return RoomJoinPermissions(boolean("friendsOnly"), boolean("canManage"))
}
