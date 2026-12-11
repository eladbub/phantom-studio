const RoonApi = require('node-roon-api'),
  Transport = require('node-roon-api-transport'),
  Status = require('node-roon-api-status'),
  Browse = require('node-roon-api-browse'),
  Image = require('node-roon-api-image');
const express = require('express'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const local = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.local.json'), 'utf8'));
const app = express(),
  BASE = local.devialetBase,
  HOST = local.host,
  PORT = local.port || 8787,
  OUTPUT = local.phantomOutputId;
const dir = path.join(__dirname, 'studio-data');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const keyFile = path.join(dir, 'control-key.txt');
if (!fs.existsSync(keyFile))
  fs.writeFileSync(keyFile, crypto.randomBytes(12).toString('hex'), { mode: 0o600 });
// Tighten permissions on installations created before the modes above were set (no-op on Windows).
try {
  fs.chmodSync(dir, 0o700);
  fs.chmodSync(keyFile, 0o600);
} catch (e) {
  console.error('Permission hardening:', e.message);
}
const key = fs.readFileSync(keyFile, 'utf8').trim();
const keyDigest = crypto.createHash('sha256').update(key).digest();
// Host names this server answers to. Anything else is treated as a DNS rebinding attempt.
const WILDCARD = ['0.0.0.0', '::', ''].includes(HOST);
const bracket = (h) => (h.includes(':') ? `[${h}]` : h);
const allowedHosts = new Set(
  [
    HOST,
    ...(['127.0.0.1', '::1'].includes(HOST) ? ['localhost'] : []),
    ...(Array.isArray(local.allowedHosts) ? local.allowedHosts : []),
  ]
    .filter((h) => typeof h === 'string' && h && !['0.0.0.0', '::'].includes(h))
    .map((h) => `${bracket(h.toLowerCase())}:${PORT}`),
);
let transport = null,
  image = null,
  connected = false,
  dev = {},
  config = {},
  configAt = null,
  zones = [],
  history = [],
  events = [],
  busy = false,
  lastSignature = '';
const historyFile = path.join(dir, 'history.jsonl'),
  eventFile = path.join(dir, 'events.jsonl');
function load(f, n) {
  try {
    return fs
      .readFileSync(f, 'utf8')
      .trim()
      .split('\n')
      .slice(-n)
      .flatMap((l) => {
        try {
          return [JSON.parse(l)];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}
history = load(historyFile, 17280);
events = load(eventFile, 500);
function append(f, obj) {
  try {
    fs.appendFileSync(f, JSON.stringify(obj) + '\n');
  } catch (e) {
    console.error('Log write:', e.message);
  }
}
function event(kind, detail) {
  const e = { t: Date.now(), kind, detail };
  events.push(e);
  if (events.length > 500) events.shift();
  append(eventFile, e);
}
function zone() {
  return transport?.zone_by_output_id(OUTPUT) || null;
}
const roon = new RoonApi({
  extension_id: 'local.phantom.audiocontrol',
  display_name: 'Phantom Audio Control',
  display_version: '0.4.0',
  publisher: 'Audio Control',
  email: 'audio-control@localhost',
  core_paired(core) {
    connected = true;
    transport = core.services.RoonApiTransport;
    image = core.services.RoonApiImage;
    status.set_status('Connected', false);
    transport.subscribe_zones((cmd, data) => {
      if (!data) return;
      if (cmd === 'Subscribed') zones = data.zones || [];
      else {
        const m = new Map(zones.map((z) => [z.zone_id, z]));
        for (const id of data.zones_removed || [])
          m.delete(typeof id === 'string' ? id : id.zone_id);
        for (const z of [...(data.zones_added || []), ...(data.zones_changed || [])])
          m.set(z.zone_id, z);
        zones = [...m.values()];
      }
    });
    event('roon', 'Connected');
  },
  core_unpaired() {
    connected = false;
    transport = null;
    image = null;
    zones = [];
    status.set_status('Disconnected', true);
    event('roon', 'Disconnected');
  },
});
const status = new Status(roon);
roon.init_services({
  required_services: [Transport],
  optional_services: [Browse, Image],
  provided_services: [status],
});
roon.start_discovery();
async function get(p) {
  const r = await fetch(BASE + '/' + p, { signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw Error('HTTP ' + r.status);
  return r.json();
}
async function collect(paths) {
  const out = {};
  const list = Object.entries(paths);
  for (let i = 0; i < list.length; i += 4)
    await Promise.all(
      list.slice(i, i + 4).map(async ([k, p]) => {
        try {
          out[k] = await get(p);
        } catch {
          out[k] = null;
        }
      }),
    );
  return out;
}
const fast = {
  source: 'groups/current/sources/current',
  quality: 'groups/current/sources/current/streamQuality',
  network: 'devices/current/network',
  volume: 'systems/current/sources/current/soundControl/volume',
  power: 'systems/current/settings/powerManagement',
};
const modes = ['neutral', 'music', 'movie', 'podcast'],
  features = ['equalizer', 'loudness', 'bassReducer', 'adaptiveVolumeLevel'];
const slow = {
  system: 'systems/current',
  devices: 'devices',
  sources: 'groups/current/sources',
  rendering: 'systems/current/settings/audio/renderingMode',
  eq: 'systems/current/settings/audio/equalizer',
  balance: 'systems/current/settings/audio/balance',
  night: 'systems/current/settings/audio/nightModeOverlay',
  neutral: 'systems/current/settings/audio/neutralModeOverride',
  latency: 'systems/current/settings/latency',
  led: 'systems/current/settings/ledMode',
  power: 'systems/current/settings/powerManagement',
  bluetooth: 'systems/current/bluetooth',
};
for (const m of modes)
  for (const f of features)
    slow[m + '.' + f] = 'systems/current/settings/audio/renderingModes/' + m + '/' + f;
async function poll() {
  const t = Date.now();
  try {
    const start = performance.now();
    const a = await collect(fast);
    dev = {
      ...a,
      online: Object.values(a).some((v) => v !== null),
      pollMs: Math.round(performance.now() - start),
      updated: new Date().toISOString(),
    };
    const s = a.source,
      w = a.network?.interfaces?.find((i) => i.interface === 'wi-fi')?.wiFi,
      z = zone();
    const point = {
      t,
      source: s?.source?.type ?? null,
      rate: s?.streamInfo?.samplingRate ?? null,
      bits: s?.streamInfo?.bitDepth ?? null,
      quality: a.quality?.streamQuality ?? null,
      rssi: w?.signal ?? null,
      poll: dev.pollMs,
      online: dev.online,
      roon: connected,
      zone: !!z,
      state: s?.playingState ?? null,
    };
    history.push(point);
    if (history.length > 17280) history.shift();
    append(historyFile, point);
    const sig = JSON.stringify([point.source, point.online, point.roon, point.zone]);
    if (sig !== lastSignature) {
      lastSignature = sig;
      event('state', sig);
    }
  } catch (e) {
    console.error(e.message);
  } finally {
    setTimeout(poll, 5000);
  }
}
async function slowPoll() {
  try {
    config = await collect(slow);
    configAt = new Date().toISOString();
  } finally {
    setTimeout(slowPoll, 60000);
  }
}
poll();
slowPoll();
// Keep approximately one day of samples and last 500 events on disk.
setInterval(() => {
  try {
    for (const [file, rows] of [
      [historyFile, history],
      [eventFile, events],
    ]) {
      fs.writeFileSync(file + '.tmp', rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
      fs.renameSync(file + '.tmp', file);
    }
  } catch (e) {
    console.error('History compact:', e.message);
  }
}, 3600000).unref();
app.disable('x-powered-by');
app.use((req, res, next) => {
  // DNS rebinding guard: a hostile page can point its own name at this server, but the
  // browser then sends that name in the Host header.
  const host = (req.get('host') || '').toLowerCase();
  if (allowedHosts.size && !allowedHosts.has(host))
    return res.status(421).type('text').send('Unknown host');
  res.set({
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/state', (req, res) =>
  res.json({
    roon: { connected, phantomAvailable: !!zone(), zone: zone(), zones },
    devialet: dev,
    config,
    configAt,
    busy,
  }),
);
app.get('/api/history', (req, res) => {
  const hours = Math.min(24, Math.max(0.25, Number(req.query.hours) || 1));
  const rows = history.filter((x) => x.t >= Date.now() - hours * 3600000);
  const step = Math.max(1, Math.ceil(rows.length / 1600));
  res.json({
    rows: rows.filter((_, i) => i % step === 0 || i === rows.length - 1),
    events: events.filter((x) => x.t >= Date.now() - hours * 3600000),
    sampleSeconds: 5,
  });
});
app.get('/api/export', (req, res) => {
  const scope = ['roon', 'devialet', 'both'].includes(req.query.scope) ? req.query.scope : 'both';
  const obj = {
    schema: 'phantom-studio-snapshot-v1',
    timestamp: new Date().toISOString(),
    note: 'Read-only snapshot; not an importable native DSP preset.',
  };
  if (scope !== 'roon') obj.devialet = { configAt, config, live: dev };
  if (scope !== 'devialet') obj.roon = { connected, zone: zone(), zones };
  res
    .attachment('phantom-' + scope + '-' + new Date().toISOString().slice(0, 10) + '.json')
    .json(obj);
});
app.get('/api/art/:id', (req, res) => {
  if (!image || !/^[a-zA-Z0-9_-]{1,128}$/.test(req.params.id)) return res.sendStatus(404);
  const timer = setTimeout(() => {
    if (!res.headersSent) res.sendStatus(504);
  }, 5000);
  image.get_image(
    req.params.id,
    { scale: 'fit', width: 640, height: 640, format: 'image/jpeg' },
    (err, type, buf) => {
      clearTimeout(timer);
      if (res.headersSent) return;
      if (err || !Buffer.isBuffer(buf) || !['image/jpeg', 'image/png'].includes(type))
        return res.sendStatus(404);
      res.type(type).set('Cache-Control', 'private, max-age=3600').send(buf);
    },
  );
});
function auth(req, res, next) {
  // Compare fixed-length digests so any header value is handled in constant time without throwing.
  const digest = crypto
    .createHash('sha256')
    .update(req.get('x-studio-key') || '')
    .digest();
  if (!crypto.timingSafeEqual(digest, keyDigest))
    return res.status(401).json({ error: 'Invalid control key' });
  const origin = req.get('origin');
  if (origin && (!origin.startsWith('http://') || !allowedHosts.has(origin.slice(7).toLowerCase())))
    return res.status(403).json({ error: 'Unexpected origin' });
  next();
}
function roonCall(method, ...args) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Roon timed out; outcome unknown')), 6000);
    try {
      transport[method](...args, (error) => {
        clearTimeout(timer);
        error ? reject(Error(String(error))) : resolve();
      });
    } catch (e) {
      clearTimeout(timer);
      reject(e);
    }
  });
}
function target() {
  const z = zone();
  if (!transport || !z) throw Error('Phantom zone unavailable');
  if (z.outputs?.length !== 1 || z.outputs[0].output_id !== OUTPUT)
    throw Error('Grouped zone: ungroup manually before using this control');
  return z;
}
async function restart() {
  const r = await fetch(BASE + '/systems/current/restart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error('Devialet HTTP ' + r.status);
}
app.post('/api/action', auth, async (req, res) => {
  if (busy) return res.status(409).json({ error: 'Another action is running' });
  busy = true;
  const { action, value } = req.body || {};
  try {
    if (action === 'transport') {
      const z = target();
      if (!['play', 'pause', 'stop', 'next', 'previous'].includes(value))
        throw Error('Unsupported command');
      if (value !== 'stop' && !z['is_' + value + '_allowed'])
        throw Error('Command not currently allowed');
      await roonCall('control', z, value);
    } else if (action === 'volume') {
      const z = target(),
        o = z.outputs[0],
        v = o.volume;
      if (
        !v ||
        v.type !== 'number' ||
        !Number.isInteger(value) ||
        value < v.min ||
        value > Math.min(v.max, 50)
      )
        throw Error('Volume must be within device limits and safety cap of 50%');
      await roonCall('change_volume', o, 'absolute', value);
    } else if (action === 'mute') {
      const z = target();
      if (!['mute', 'unmute'].includes(value)) throw Error('Invalid mute command');
      await roonCall('mute', z.outputs[0], value);
    } else if (action === 'settings') {
      const z = target(),
        s = {};
      if (typeof value?.shuffle === 'boolean') s.shuffle = value.shuffle;
      if (typeof value?.auto_radio === 'boolean') s.auto_radio = value.auto_radio;
      if (['disabled', 'loop', 'loop_one'].includes(value?.loop)) s.loop = value.loop;
      if (!Object.keys(s).length) throw Error('No valid settings');
      await roonCall('change_settings', z, s);
    } else if (action === 'release') {
      const z = target();
      await roonCall('control', z, 'stop');
    } else if (action === 'restart') {
      if (value !== 'CONFIRM') throw Error('Confirmation required');
      await restart();
    } else if (action === 'recover') {
      if (value !== 'CONFIRM') throw Error('Confirmation required');
      const z = zone();
      if (z) {
        target();
        await roonCall('control', z, 'stop');
      }
      const fresh = await get(fast.source);
      if (fresh.playingState === 'playing' && fresh.source?.type !== 'raat')
        throw Error('Non-Roon source is playing; stop it first');
      await restart();
    } else throw Error('Unknown action');
    event('action', action + ': accepted');
    res.json({ ok: true, message: 'Command accepted; check live state for result.' });
  } catch (e) {
    event('action-error', String(action) + ': ' + e.message);
    res.status(400).json({ error: e.message });
  } finally {
    busy = false;
  }
});
app.use(express.static(path.join(__dirname, 'public'), { etag: false, dotfiles: 'deny' }));
// Never return stack traces or internal paths to the client.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('Request error:', err.message);
  res.status(status).json({ error: status === 500 ? 'Internal error' : 'Bad request' });
});
app.listen(PORT, HOST, () => {
  if (WILDCARD && !allowedHosts.size)
    console.warn(
      'WARNING: bound to all interfaces with no allowedHosts; Host header validation is disabled.',
    );
  console.log('PHANTOM STUDIO V0.4 http://' + HOST + ':' + PORT);
  console.log('Control key (keep private): ' + key);
  console.log('Read-only dashboard; key required for changes. LAN only.');
});
