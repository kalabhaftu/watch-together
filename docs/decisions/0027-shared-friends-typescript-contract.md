# ADR 0027: Shared Friends TypeScript wire contract

Date: 2026-12-02  
Status: accepted.

## Context

The web client and Tauri Friends screen had separate validators for the same friend profiles, friend books, and request responses. That allowed clients to accept different wire shapes and forced UI/state code to know about response parsing. The desktop direct-message workspace also trusted a typed Tauri result for the friends list.

## Decision

- Use `packages/contracts/friends.ts` as the canonical TypeScript parser and DTO source for friend profiles, books, requests, accepted-friend responses, and exact search.
- Keep platform transport adapters responsible for invoking their own API boundary and validating each response with the shared parser.
- Keep desktop friend list/polling state, relationship actions, and presentation in separate modules. Friend UI components consume shared DTO types directly.
- Require nonblank display names and UTC timestamp strings ending in `Z`; reject invalid payloads consistently in web and Tauri TypeScript clients.

## Consequences

Cross-client TypeScript consumers now reject the same malformed friend responses, and desktop conversation setup shares the validated friend-book transport. Rust continues to validate native command responses in Rust modules. Web typecheck/build and desktop syntax-only transpilation passed for this change; Tauri module/type resolution and runtime remain unverified because desktop packages are absent.
