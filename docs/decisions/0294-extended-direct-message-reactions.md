# Extended direct-message reactions

Direct messages use the same searchable emoji picker and single-grapheme validation as room chat. A message can have up to 64 distinct reactions. Additions check the limit while holding the message lock.

The `reactions-v2` list returns extended choices. The original list retains the six legacy choices for older clients. The existing mutation endpoint accepts extended reactions. Web shares the picker with room chat.

Apply migration 0109 before starting the updated API and Web release. Browser interaction and PostgreSQL behavior remain unverified.
