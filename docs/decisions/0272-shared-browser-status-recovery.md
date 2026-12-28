# 0272 Shared-browser status recovery

The API periodically asks the supervisor for the status of running sessions over the existing authenticated connection. A confirmed non-running session enters the existing stop, grant revocation and termination-audit workflow.

The status endpoint returns only a boolean. An unavailable supervisor, an unsupported endpoint or a session still starting leaves the API record unchanged for a later retry. The supervisor performs worker health reconciliation separately, so status can lag a worker failure until that pass completes.

When deploying this change, update the supervisor before the API. Older supervisors do not provide the status endpoint. Live recovery and cleanup still require verification in the target environment.
