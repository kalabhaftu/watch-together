# Free large rooms

Room owners can configure up to 150 members on every account. New rooms retain the default limit of 50. Room membership, ownership and existing authorization rules remain enforced by the API.

The reference advertises screen and file relay to 100+ viewers. Screen sharing uses the existing LiveKit path and owner-published HLS uses the bounded room relay. The higher member limit allows those viewers to join the same room. It does not guarantee that a particular server can sustain 150 simultaneous viewers.

Room presence, moderation, viewer playheads and read counts must accept the same membership range. Independent limits on request batches, invitations and retained message history remain in place. The default HLS relay is process-local. A shared Redis store is available for multiple API instances. Configure LiveKit and network capacity for the intended audience.

Apply the room-capacity migration before using the larger limit. Coordinate client releases because older clients reject room sizes above 50. No load or live media verification was performed for this change.
