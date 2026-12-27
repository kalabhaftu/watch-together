# Desktop social notifications

## Decision

An account-scoped desktop toast provider presents dismissible success and error feedback for friend and block actions. Success messages expire and errors remain until dismissed or displaced by the bounded queue. Inline feedback remains available without duplicate live announcements.

## Verification

Desktop TypeScript passed. Native appearance and screen-reader behavior remain unverified.
