# Conditional watchlist reads

Personal and room watchlist GETs authorize and load the current list before comparing a weak SHA-256 entity tag. Responses remain private and no-store. Lists over 1 MiB omit the validator.

Web retains one validated list per mounted view in memory and sends its tag on subsequent reads. Viewer changes, mutations and unmount clear the entry. A 304 is accepted only when its tag matches the retained entry. This reduces response bytes while preserving authorization checks. Live handover and account-switch behavior remain unverified.
