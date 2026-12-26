# ADR 0077 Neko supervisor startup

The supervisor and gateway build outputs include an ESM root package scope and a CommonJS scope for compiled workspace contracts. The staging script validates both scopes before activating the supervisor release. Rebuild the gateway image to retain these scopes when recreating its container.

The copied Neko command explicitly clears `webrtc.ip_retrieval_url`. The pinned image defaults to an external IP lookup, and Viper ignores empty environment values. The explicit flag avoids that startup request. The expected command is checked before and after rewriting. See the pinned [Neko configuration](https://github.com/m1k1o/neko/blob/v3.2.0/server/internal/config/webrtc.go) and [supervisord configuration](https://github.com/m1k1o/neko/blob/v3.2.0/runtime/supervisord.conf).

Worker health checks retain the pinned image command and use a shorter startup interval within the supervisor budget. Docker inspection compares object keys without relying on serialization order. These changes require verification on the target daemon.

The pinned Neko Chromium image starts supervisord as root and drops privileges to UID 1000 for the desktop processes. Running the image as UID 1000 prevents its supervisor from managing those processes. The worker now starts supervisord as container root with all capabilities dropped except CHOWN, SETUID, SETGID and KILL. The rootless Docker daemon, runsc runtime, read-only root filesystem, private namespaces and resource limits remain required. No host mounts or host capabilities are granted to the worker.

Neko's Chromium configuration includes the `--bwsi` guest-session flag. Chromium documents this flag as disabling extensions. The fixed startup command copies the pinned configuration into private tmpfs, removes the single expected flag and starts the original supervisord. It fails if the expected configuration is absent. The managed policy still limits installation to the explicitly approved extensions.

This adjusts the non-root startup requirement in [ADR 0074](0074-isolated-shared-browser.md) for the supervisor process only. The desktop processes must run as the unprivileged image user. The pinned image, capability set, extension installation and filtering, isolation, and WebRTC path still require verification on the target Linux host before general use.

Sources include the upstream [runtime configuration](https://github.com/m1k1o/neko/blob/v3.2.0/runtime/supervisord.conf), [Chromium configuration](https://github.com/m1k1o/neko/blob/v3.2.0/apps/chromium/supervisord.conf), and [Chromium switch definitions](https://chromium.googlesource.com/chromium/src/+/master/chrome/common/chrome_switches.cc).
