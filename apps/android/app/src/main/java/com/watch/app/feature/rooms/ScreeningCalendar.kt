package com.watch.app.feature.rooms

import com.watch.app.core.contracts.RoomScreening
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

private val calendarTimestamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC)

internal fun screeningCalendar(screening: RoomScreening, roomName: String): String {
    val startsAt = Instant.parse(screening.startsAt)
    val lines = listOf(
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Watch//Screenings//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        "UID:${screening.id}@watch.local",
        "DTSTAMP:${calendarTimestamp.format(Instant.now())}",
        "DTSTART:${calendarTimestamp.format(startsAt)}",
        "SUMMARY:${escapeCalendarText(screening.title)}",
        "DESCRIPTION:${escapeCalendarText("Watch screening in $roomName")}",
        "END:VEVENT",
        "END:VCALENDAR",
    )
    return lines.joinToString("\r\n") { foldCalendarLine(it) } + "\r\n"
}

private fun escapeCalendarText(value: String): String = value
    .replace("\\", "\\\\")
    .replace("\r\n", "\n")
    .replace("\r", "\n")
    .replace("\n", "\\n")
    .replace(";", "\\;")
    .replace(",", "\\,")

// Calendar content lines are limited to 75 UTF-8 octets before folding.
private fun foldCalendarLine(value: String): String {
    val result = StringBuilder()
    var octets = 0
    value.codePoints().forEach { point ->
        val character = String(Character.toChars(point))
        val length = character.toByteArray(Charsets.UTF_8).size
        if (octets + length > 75) {
            result.append("\r\n ")
            octets = 1
        }
        result.append(character)
        octets += length
    }
    return result.toString()
}
