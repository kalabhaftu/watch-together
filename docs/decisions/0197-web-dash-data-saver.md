# Web DASH data saver

Web DASH automatic quality selection now follows the account data-saver mode and available browser network estimates. Balanced, Data Saver and Extreme cap automatic selection at 720p, 480p and 240p respectively. Network caps can tighten those limits. High and manual quality choices remain explicit overrides.

The cap uses Shaka's automatic-selection restrictions, leaving all tracks available for manual selection. If the manifest has no track within the cap, the player may choose its lowest available bandwidth track. Guest playback uses automatic mode with the available network estimate.

Web TypeScript checking passed. DASH playback, network transitions and actual data consumption remain unverified in a browser.
