# Shared-browser controller smoke

## Decision

Provide a staging smoke command that creates two disposable guest accounts and a private room. It checks nonmember denial, invitation redemption, owner-only controller assignment, revocation, member removal and denial of the former member's gateway credential. Cleanup verifies the room's ownership and membership before removing the disposable resources.

## Verification

The staging run passed the API authorization and gateway identity checks. It did not exercise a second browser's live input channel, audio output or extension filtering.
