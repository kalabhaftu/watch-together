# Room moderator permissions

## Decision

The owner can designate current room members as moderators. A moderator can remove or ban ordinary current members and delete their room messages. Moderators cannot act on the owner or other moderators. The owner retains room settings, moderator assignment, unbanning, and ownership transfer. Members can still edit and delete their own messages under the existing rules.

The moderator flag is stored on the membership. Removing a member removes the flag with the membership. Ownership transfer and account-deletion handoff clear the new owner's moderator flag. Migration 0087 defaults all existing memberships to ordinary members and prevents an owner from also being marked moderator.

The authenticated Web moderation screen at `/rooms/{id}/moderation` provides assignment, member actions and paginated chat review. Room settings links to it for owners and moderators under [ADR 0188](0188-web-room-settings-navigation.md). Android room tools provide moderator assignment, member actions and paginated message review using the same server permissions.

Room summaries and member details expose `isModerator` for authorized members. Moderator changes publish the existing roster invalidation, allowing clients to refresh these values. Older responses without the field are treated as ordinary membership by the TypeScript reader.

## Verification

API build, Web typecheck and Drizzle migration consistency passed. Migration application, live authorization, media disconnect and browser behavior remain unverified.
