# Phantom Studio
Local audio observability and control for Roon and Devialet. No audio is routed through this application.

## Setup
Install Node.js and Git, run `npm install`, copy `config.example.json` to `config.local.json`, enter local device details, then `npm start`. Authorize Phantom Audio Control in Roon Settings / Extensions. Keep this directory on the home network; do not port-forward. The configuration and control key are local only. See docs/ for details.

V0.4 is the baseline verified by the owner on Windows, with deployment-specific values moved out of source control. This repository does not include the user's runtime data or credentials.
