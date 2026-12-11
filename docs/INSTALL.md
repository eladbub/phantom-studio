# Installation and deployment

## Development (macOS or Windows)
1. Install Node.js and Git. Node 26 was used in the original Windows installation; other versions require testing.
2. Run `npm install` (Roon dependencies are pinned to Git commits). A lockfile is committed; use `npm ci` for a reproducible install.
3. Copy `config.example.json` to `config.local.json` and edit `host`, `port`, `devialetBase`, `phantomOutputId` and, when needed, `allowedHosts`. The example is intentionally not runnable until device details are supplied.
4. Run `npm run check` then `npm start`. Approve the Roon extension on the intended server. Use the URL printed by the server. Unlock controls using the key printed locally; never share it.
5. For LAN access, bind to the intended local interface, and restrict inbound connections in the OS firewall to trusted devices. Keep HTTP read-only use on a trusted LAN; deploy trusted HTTPS before regular control use.

## Existing Windows deployment
The working installation may have an inline device configuration. Do not replace it blindly. Stop the existing process, back up the entire directory locally (including Roon authorization state and studio-data), and migrate settings into `config.local.json`. Test in a separate directory/port first, avoiding concurrent instances with the same Roon extension identity. Preserve local runtime data and never copy it into Git. The repository bootstrap does not modify the Windows host.
