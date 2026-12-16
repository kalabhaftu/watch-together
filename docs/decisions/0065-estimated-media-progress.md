# ADR 0065: Estimated media-processing progress

Date: 2026-12-17
Status: implemented in source; runtime behavior remains unverified.

## Context

The media-processing job already exposes a nullable integer percentage, but the worker could only show a stage while FFmpeg was running. A useful estimate must cross the network-disabled processor boundary without exposing media paths or allowing an old attempt to overwrite current job state.

## Decision

- Read FFmpeg's bounded `out_time_us` progress records for each HLS rendition and combine them into an approximate 1–90 percentage range. During the optional thumbnail stage, report 95. The percentage is a processing estimate, not a promise of elapsed wall-clock time or a media-completion percentage.
- Send reports through an attempt-scoped, atomically replaced JSON file in the existing private IPC outbox. The trusted worker opens it without following links, validates exact fields and identifiers, and updates only the matching active probing attempt.
- Keep values monotonic within one active attempt and its worker recovery; a new retry begins without the old attempt's estimate. The successful finalizer alone sets 100; queued, failed, and canceled jobs clear the estimate.
- Label Web values as estimated while processing and complete only when the job is ready.

## Consequences

No schema migration or new dependency is required. FFmpeg timestamps can be approximate for variable-frame-rate inputs and remuxing. Processor restart, IPC recovery, and database update behavior still need runtime verification with the isolated PostgreSQL/Redis/Compose setup.
