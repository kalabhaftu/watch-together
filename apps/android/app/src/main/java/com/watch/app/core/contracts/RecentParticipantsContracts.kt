package com.watch.app.core.contracts

import kotlinx.serialization.Serializable
import java.time.Instant

@Serializable
data class RecentParticipant(
    val id: String,
    val username: String,
    val displayName: String,
    val lastSeenAt: String,
)

@Serializable
data class RecentParticipantsResponse(val participants: List<RecentParticipant>) {
    fun isValid(): Boolean {
        if (participants.size > MAX_ROOM_CAPACITY) return false
        val ids = mutableSetOf<String>()
        return participants.all { person ->
            UUID_PATTERN.matches(person.id) && ids.add(person.id.lowercase()) &&
                USERNAME_PATTERN.matches(person.username) && person.displayName.isNotBlank() &&
                person.displayName.codePointCount(0, person.displayName.length) <= 50 &&
                person.lastSeenAt.length <= 40 && runCatching { Instant.parse(person.lastSeenAt) }.isSuccess
        }
    }

    private companion object {
        val UUID_PATTERN = Regex("[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", RegexOption.IGNORE_CASE)
        val USERNAME_PATTERN = Regex("[a-z0-9_]{3,24}")
    }
}
