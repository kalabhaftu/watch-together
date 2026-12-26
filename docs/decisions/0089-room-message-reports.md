# 0089 Room message reports

## Decision

Current room members can report another member's visible, non-deleted message using a reason and optional plain text of at most 500 UTF-8 bytes. The API checks membership, message visibility and blocks. A repeated report returns the original report and its current status. It does not reopen or replace a decision.

The room owner can list open reports and mark them resolved or dismissed. The API verifies current ownership and membership on each request. Decisions record the reviewer and time. Review does not delete the message. The review list contains the message identifier, reason, submitted details and up to 500 characters of the current message when visible to the owner. Deleted or blocked messages have no preview. Message content is not copied into reports, and the reporter's identity is not exposed.

Reports are removed when their room, message or reporter account is permanently deleted. Soft-deleting a message retains its report. Account export v5 includes the requester's own reports without reviewer identity or message content.

## Deployment and limits

Apply migration 0066 before starting the updated API. Web submission and owner review are implemented. Desktop has native commands, shared-contract validation and standalone report UI components. The desktop message menu and room options are being redesigned, so those components still need to be mounted in the current UI. Verify authorization, concurrent submissions and decisions, pagination, deletion and account export on the target database and browser. A platform-wide administration and escalation queue remains outside this room-owner workflow.
