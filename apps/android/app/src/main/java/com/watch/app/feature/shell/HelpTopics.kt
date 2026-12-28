package com.watch.app.feature.shell

/** Guidance shared by the help screen and its topic navigation. */
internal data class HelpTopic(
    val title: String,
    val questions: List<Pair<String, String>>,
    val destination: WatchRoute? = null,
    val destinationLabel: String? = null,
)

internal val helpTopics = listOf(
    HelpTopic("Guest access", listOf(
        "Can I watch without an account?" to "Open a guest-enabled invitation from the host. You can watch supported room video while access remains valid. The host can revoke the link.",
        "How do I chat or join a call?" to "Continue with a temporary guest account or sign in when prompted in the room. Invite-only viewing has fewer features than room membership.",
        "Why can’t I see the current video?" to "Private uploads and local files require signed-in room access. Local files must match the room’s file fingerprint. Ask the host for a supported HTTPS video if needed.",
    )),
    HelpTopic("Invitations", listOf(
        "How do I join a room?" to "Paste the full invitation link into Join a room. Enter the room password if prompted. A locked room cannot accept new joins until the owner unlocks it.",
        "How do I share or revoke a link?" to "The room owner can create a link in room settings, choose its expiry and use limit, and allow guest viewing. Active links can be revoked there. Share links only with people you trust.",
        "What if my invitation stops working?" to "A link may have expired, reached its use limit or been revoked. Ask the owner for a new link. Revoking a link also ends access that depends on its guest grant.",
    ), WatchRoute.JoinInvite(), "Join a room"),
    HelpTopic("Playback", listOf(
        "How do I catch up if my video is behind?" to "Use Catch up on this device in the room player to request the current room position without changing playback for everyone. Some sources and unseekable timelines do not support catch-up.",
        "Why is my video paused or silent?" to "Load the current source on your device if prompted. Check the player volume and device sound settings. YouTube availability and playback options depend on the video and provider.",
        "Can I play a discovery result?" to "Discover provides catalog information and watchlist links. A catalog page is not a playable video. Add a video link you have permission to use or choose an available shared source in the room.",
    ), WatchRoute.Discover, "Open Discover"),
    HelpTopic("Room permissions", listOf(
        "Who can control playback?" to "The owner manages the source and queue. The owner can allow members to play, pause, seek, change speed and repeat the current video without granting permission to change the source or queue.",
        "Who can send or moderate chat?" to "The owner can disable new messages and edits while existing messages remain visible. Members can report another member’s message. The owner can review reports and remove messages in the room.",
    )),
    HelpTopic("Feature availability", listOf(
        "Why is a feature missing?" to "Features depend on your room role, account, device permissions and server configuration. Shared-browser access may be disabled. Camera, microphone and screen sharing require device permission and support.",
        "What can I check when the service is slow?" to "Open Connection status for API reachability and a local network estimate. Check your internet connection and refresh the room if it reconnects.",
    ), WatchRoute.Connection, "Connection status"),
)
