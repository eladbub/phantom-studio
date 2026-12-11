# Changelog

## 0.4.1
Security hardening and repository cleanup. No functional changes to the dashboard.
- Host header allow list (DNS rebinding guard) with optional `allowedHosts` in the local configuration
- Strict Content Security Policy; inline script and styles moved to `public/app.js` and `public/style.css`
- Clickjacking, MIME sniffing and referrer headers
- Control key comparison no longer throws on unusual header values
- Generic error responses; key file and data directory created with owner only permissions
- `package-lock.json` committed; source formatted with Prettier; MIT license added

## 0.4.0
Original integrated dashboard, live metadata, telemetry history, separate configuration and automation screens. Portable baseline moves local configuration out of source.

## Unreleased (0.5 development)
Experimental player redesign and profile management. Not yet validated on the owner's devices. Devialet DSP editing remains disabled.
