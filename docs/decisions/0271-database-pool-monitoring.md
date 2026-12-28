# Database pool monitoring

The restricted service-health view exposes PostgreSQL pool counters for the API instance handling the request. It reports the maximum, total, idle and waiting connection requests. The counters do not include credentials, SQL or other instances.

The field is optional for compatibility with earlier API releases. A ready database result still depends on the existing authenticated health query. The snapshot does not measure PostgreSQL server-wide capacity or prove that a waiting request will succeed.
