# Security and privacy

Phantom Studio is a control plane for audio devices on a home network. It is built to run on a trusted LAN only. Do not expose it to the internet and do not port forward to it.

## Threat model

| Threat | Mitigation |
| --- | --- |
| Another device on the LAN sends control commands | Every state changing request needs the local control key (96 random bits, compared in constant time) |
| A web page in the owner's browser sends commands (CSRF) | The key travels in a custom header, and the `Origin` header must match an allowed host |
| DNS rebinding: a hostile site points its own name at the server to read the API | Requests whose `Host` header is not on the allow list are rejected with 421 |
| Clickjacking of an unlocked dashboard | `frame-ancestors 'none'` and `X-Frame-Options: DENY` |
| Script injection through track or device metadata | The UI builds the DOM with `textContent` only; a strict Content Security Policy allows scripts and styles from the server itself only (no inline code) |
| Error responses leaking paths or stack traces | A final error handler returns generic messages |
| Other local users reading the control key | `studio-data/` is created with mode 700 and the key file with mode 600 (POSIX systems) |
| Dependency tampering | `package-lock.json` is committed; Roon libraries are pinned to exact Git commits |

## Known limitations

- Read endpoints (`/api/state`, `/api/history`, `/api/export`, `/api/art`) are not authenticated. Anyone on the LAN who can reach the port can read playback state and device configuration.
- Transport is plain HTTP. The control key is not encrypted on the wire, so a device that can sniff the LAN can capture it. Put a trusted HTTPS reverse proxy in front before using the controls on a network you do not fully trust.
- The control key is printed to the server console at startup. Treat console output and logs as sensitive.
- When `host` is set to `0.0.0.0` or `::` and `allowedHosts` is empty, Host header validation is disabled and a warning is logged. Set `allowedHosts` in that case.
- Restart and recovery actions interrupt playback. Devialet DSP writes are not implemented.

## Repository hygiene

Runtime files, local configuration, keys, certificates, Roon authorization state and playback history never belong in Git; `.gitignore` denies them by default. Inspect staged files before every commit.

## Reporting a vulnerability

Please use GitHub private vulnerability reporting on this repository (Security tab, Report a vulnerability) and do not open a public issue.
