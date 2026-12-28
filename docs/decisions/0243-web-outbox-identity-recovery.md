# Web outbox identity recovery

Room chat and direct-message outboxes retry transient account verification failures while the page is visible and the browser reports online. The retry delay grows to 30 seconds. A successful verification or signed-out response resets the retry schedule.

Message retries retain their existing persisted schedule and account identifiers. Requests still require server-side authorization. Hidden or offline pages rely on the existing visibility and online handlers to resume.

Web typecheck, production build and asset budgets passed. Live account-service outages and browser recovery remain unverified.
