# 0092 Platform report escalation

## Decision

A current room owner can explicitly escalate an open message report to platform administrators with a required plain-text note of at most 500 UTF-8 bytes. The first submission wins. Repeating the request returns the existing status and does not replace the note.

The restricted administration queue contains only explicitly escalated reports, their room and report identifiers, reason, owner note and creation time. It excludes message content, reporter identity and the reporter's private details. Administrators use the existing verified-account allowlist and can mark an escalation resolved or dismissed in Web. Administration is Web-only. Desktop room owners can submit escalations through the room-owner workflow. This decision does not change the room owner's report status or delete a message.

Account export v6 includes the requester's own escalation notes and review decisions. Earlier export versions remain available. Deleting the underlying report permanently removes its escalation.

## Deployment and limits

Apply migration 0067 before starting the updated API. Configure `ADMIN_USER_IDS` on the API host. Verify owner and administrator authorization, duplicate submissions, concurrent decisions, deletion and export against the target database. The workflow does not provide platform-wide message browsing or automatic enforcement.
