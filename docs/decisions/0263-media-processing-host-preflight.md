# Media processing host preflight

The staging API reported media processing idle. The Linux Compose deployment requires an isolated processor, a coordinator, private filesystem mounts and valid database and Redis configuration.

A read-only preflight checks the host configuration, ownership, permissions, path separation and available space without printing connection credentials. It does not create directories, connect to services, start containers or establish hard-link support. Compose configuration, image availability, runtime health and a real upload still require separate verification before enabling the API flag.
