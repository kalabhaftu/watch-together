# 0275 Activity stage controls and piano

## Decision

Place activity actions in the room toolbar and remove duplicate stage navigation. Use compact, named icon actions when the toolbar narrows. Keep game controls close to their boards.

Share the Web and desktop piano keyboard and arcade board. Use octave navigation for the full 88-key piano range, with the API validating MIDI pitches 21–108. Android uses the same range in its native keyboard and synthesizer.

## Consequences

The expanded note range requires updated clients. Older clients with the previous range may reject activity responses containing new notes. Coordinate client updates before enabling the expanded range for mixed-version rooms. Web, desktop and API TypeScript checks and the desktop Vite production build passed. Browser layout, touch and audio behavior still need manual verification.
