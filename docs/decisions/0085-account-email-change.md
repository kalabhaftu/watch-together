# 0085 Account email change

## Decision

Verified accounts can request an email change after entering their current password. The API binds a short-lived, single-use challenge to the proposed address and delivers the link through the encrypted email outbox. Email delivery must be configured, including in development. The address is never returned to the requesting client.

Confirmation locks the account and challenge, checks uniqueness, updates the verified address and revokes all sessions. Older challenges are invalidated. Login rechecks the current email under the account lock. Expired or consumed proposed addresses are cleared by bounded periodic maintenance. In-flight provider requests cannot be recalled.

The Web confirmation page reads the token from the URL fragment and removes it from the address bar before submitting an explicit confirmation.

## Deployment and verification

Apply migration 0063 before starting the updated API. Verify configured delivery, duplicate-address handling, concurrent credential changes, session revocation, expiry and retention cleanup against PostgreSQL and a browser. Desktop management remains open.
