# Phantom Studio

Local audio observability and control for Roon and Devialet Phantom systems. The application is a control plane; it does not carry or process the audio stream.

## Features (v0.4)
- Unified now playing, album art, incoming audio format and connection status
- Local telemetry history and source/connection events
- Devialet rendering-mode and EQ configuration readback, JSON snapshots
- Roon transport and queue settings, protected by a local control key
- Manual release of Roon output and guarded restart/recovery actions
- Responsive browser interface for desktop, tablet and phone

## Quick start
Install Node.js and Git. Run `npm install`, copy `config.example.json` to `config.local.json`, set your device details, then run `npm start`. Authorize the extension in Roon Settings > Extensions. Start on loopback, then set the host to your LAN address for mobile access. Do not expose this service to the internet.

See [installation](docs/INSTALL.md), [architecture and API](docs/ARCHITECTURE.md), [security](docs/SECURITY.md) and [roadmap](ROADMAP.md).

The original v0.4 UI and basic Roon controls were exercised on Windows by the owner. The portable repository adaptation has not yet been deployment-tested. The v0.5 development branch is experimental. No runtime data or credentials belong in this repository.
