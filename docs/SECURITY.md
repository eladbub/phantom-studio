# Security and privacy

Private personal repository only. No public exposure or port forwarding. Keep runtime files, local configuration, keys, certificates, Roon authorization and playback history out of Git. The Roon SDK may persist state in config.json; it is ignored. Inspect staged files before every commit. Do not add workplace source code or internal infrastructure details.

Current v0.4 read endpoints are unauthenticated on the bound interface. A local key protects changes, but HTTP does not encrypt it. Use only on a trusted LAN; trusted HTTPS and stronger authentication are required before broader access. Restart interrupts playback; no automatic recovery is enabled. Back up configuration before any future device writes, validate readback, and avoid guessing API methods.
