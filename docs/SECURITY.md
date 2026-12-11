# Security and privacy

Private personal repository only. No public exposure or port forwarding. Keep runtime files, local configuration, keys, certificates, Roon authorization and playback history out of Git. The Roon SDK may persist state in config.json; it is ignored. Inspect staged files before every commit. Do not add workplace source code or internal infrastructure details.

Current v0.4 read endpoints are unauthenticated on the bound interface. A local key protects changes, but HTTP does not encrypt it. Use only on a trusted LAN; trusted HTTPS and stronger authentication are required before broader access. Restart interrupts playback; no automatic recovery is enabled. Back up configuration before any future device writes, validate readback, and avoid guessing API methods.

## V0.5 trusted LAN mode (optional)

Set `trustedLan: true` in the ignored local config only when the Node backend listens on `127.0.0.1` behind Caddy, `publicOrigin` is the trusted private IPv4 HTTPS URL, and inbound access is restricted to the intended home /24. The UI opens ready to control, without Unlock. The backend requires the expected Host, HTTPS proxy headers, same-subnet client, a custom request header and same-origin POST. These are browser cross-origin defenses, not user authentication. Any client on that subnet can issue supported commands; keep untrusted and guest devices isolated, never expose this mode to the internet, and disable it if you need per-user access. Existing volume limits and confirmations are unchanged. Set `trustedLan: false` and restart to restore key-based access.
