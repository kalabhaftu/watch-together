# Extended room reactions

Web offers searchable emoji reactions and accepts a pasted emoji. The API stores a single emoji grapheme per reaction, with up to 64 distinct emoji per message. The room message row serializes additions when checking the limit.

The `message-reactions-v2` list returns all supported reactions. The original list continues to return the six legacy choices for older clients. The existing mutation endpoint accepts extended reactions. Direct-message reactions retain their existing choices.

Apply migration 0108 before starting the updated API and Web release. Web and API production builds and Drizzle consistency passed. Database behavior and interactive picker behavior remain unverified.
