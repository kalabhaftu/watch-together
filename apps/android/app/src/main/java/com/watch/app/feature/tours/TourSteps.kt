package com.watch.app.feature.tours

enum class TourTarget {
    HOME_ACTIONS, HOME_ROOMS, HOME_SHORTCUTS,
    ROOM_STAGE, ROOM_PLAYER, ROOM_SIDE, ROOM_OPTIONS, GUEST_STAGE, GUEST_ACCOUNT,
}

internal data class TourStep(val target: TourTarget, val title: String, val description: String)

internal fun tourSteps(kind: TourKind): List<TourStep> = when (kind) {
    TourKind.HOME -> listOf(
        TourStep(TourTarget.HOME_ACTIONS, "Start or join a room", "Create a private room, or join one with an invitation link."),
        TourStep(TourTarget.HOME_ROOMS, "Your rooms", "Return to a room you have joined or marked as a favorite."),
        TourStep(TourTarget.HOME_SHORTCUTS, "Find your library and friends", "Browse titles, manage your media, or find friends from here."),
    )
    TourKind.ROOM -> listOf(
        TourStep(TourTarget.ROOM_STAGE, "Choose a stage", "Switch between the player, call media and the virtual browser."),
        TourStep(TourTarget.ROOM_PLAYER, "Watch together", "Add media and use the player controls to follow the room's playback."),
        TourStep(TourTarget.ROOM_SIDE, "Chat and see people", "Switch between room chat and the people here. Call controls appear when a call is active."),
        TourStep(TourTarget.ROOM_OPTIONS, "Room options", "Open room options for invitations, permissions and other room settings available to you."),
    )
    TourKind.GUEST_ROOM -> listOf(
        TourStep(TourTarget.GUEST_STAGE, "Watch the room", "The host selects the video. Your playback follows the room."),
        TourStep(TourTarget.GUEST_ACCOUNT, "Join the conversation", "Continue with an account to use chat, calls and screen sharing."),
    )
}
