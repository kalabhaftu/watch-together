# Username discovery privacy

Registered accounts can disable exact username discovery. Existing and new accounts remain discoverable by default. The API checks the preference during search and again while holding the account lock when creating a request. Visible recent participants can still send requests. Existing friendships and room access are unchanged.

Migration 0101 adds the profile preference. Account export v10 includes it, while earlier export versions retain their existing shape. Web and desktop expose the setting and use the versioned export contract. Apply the migration before releasing the API. Live database behavior remains unverified.
