# Architecture and API

Browser (desktop/iOS/Android) -> local Node.js / Express backend -> Roon SDK and Devialet HTTP API. The backend polls telemetry and configuration and stores bounded local history. The browser reads the merged state; audio follows its original path.

## Devialet capabilities observed on DOS 3.2.9
Readback: current source, sample rate/bit depth/channels when reported, stream quality (raw unknown scale), optical lock when applicable, network RSSI, volume, power, rendering mode, EQ and per-mode loudness/bass reducer/adaptive volume, balance, latency, LED and Bluetooth. Restart was tested on the owner's hardware. Other Devialet writes are not verified and must not be enabled by guessing payloads.

## Roon capabilities
Transport subscription, output ID lookup, now playing and image service, transport commands and supported queue settings. No public MUSE DSP editor or complete Signal Path is implemented. Grouped outputs are blocked for control in this version. The local volume cap is 50%.

## Local routes (v0.4)
- `GET /api/state`: merged state and configuration
- `GET /api/history`: telemetry and events
- `GET /api/export`: read-only snapshot
- `GET /api/art/:id`: album artwork proxy
- `POST /api/action`: authenticated control request; acceptance is not proof of final device state

The EQ chart represents configured band gains, not a measured acoustic response. Poll time is API collection duration, not audio transport latency. StreamQuality has an unverified numeric scale; do not use it to rank audible quality. Missing fields are not zero.
