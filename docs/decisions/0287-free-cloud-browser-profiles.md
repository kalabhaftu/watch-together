# Free shared-browser profiles

Room owners can select an operator-approved cloud profile when starting a browser. The Web and desktop panels also offer session lengths within the API's configured maximum and display presets within the supervisor's configured maximum. These selections use no subscription or paid tier. Local workers retain their default behavior.

Cloud mode remains opt-in and can incur infrastructure charges. The existing `SHARED_BROWSER_CLOUD_*` settings define the `default` profile. Optionally set `SHARED_BROWSER_CLOUD_PROFILES_FILE` to an absolute path to a regular file owned by the supervisor user, with mode 0600 and no symlink. The file contains a JSON array of up to seven additional profiles. Each profile supplies `id`, `label`, `region`, `size`, `image` and `networkId`. The label is public. Use a short lowercase ID beginning with a letter. Values must match the configured provider and private network requirements.

```json
[
  {
    "id": "eu-large",
    "label": "Europe, larger worker",
    "region": "fsn1",
    "size": "cpx41",
    "image": "REPLACE_WITH_IMAGE_ID",
    "networkId": "REPLACE_WITH_PRIVATE_NETWORK_ID"
  }
]
```

The example values require replacement. Each network must be privately reachable from the supervisor and gateway. The global `SHARED_BROWSER_CLOUD_MAX_VMS` limit covers all profiles, including pending deletions. New allocations record a fingerprint of their infrastructure configuration. Restore the original profile settings before recovering or deleting an allocation if those settings change.

Migration 0106 adds the requested profile to the API's idempotency record. Coordinate the API, supervisor and Web release. Drain browser sessions and retain compatible state backups before rolling back. Older supervisor versions may not read the new state. Existing allocations without profile fingerprints retain the legacy default-profile checks.

Source checks do not verify provider provisioning, private routing, media delivery or cleanup against a live cloud. No cloud resources were provisioned during this change.
