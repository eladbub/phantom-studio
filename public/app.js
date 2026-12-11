const $ = (id) => document.getElementById(id),
  el = (tag, cls, text) => {
    const x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  },
  add = (p, ...xs) => {
    p.append(...xs);
    return p;
  };
let state = {},
  hist = { rows: [], events: [] },
  active = 'Overview',
  hours = 1,
  token = sessionStorage.getItem('studioKey') || '',
  mode = 'music',
  pending = false,
  lastHistory = 0,
  refreshTimer;
const tabs = ['Overview', 'Analytics', 'Devialet', 'Roon', 'Automation'];
function safe(v) {
  return v == null ? '\u2014' : typeof v === 'object' ? JSON.stringify(v) : String(v);
}
function time(n) {
  return n == null ? '--' : Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
}
function panel(title, tag) {
  const p = el('section', 'panel');
  add(p, add(el('div', 'section-title'), el('span', '', title), el('span', 'chip', tag || '')));
  return p;
}
function row(p, k, v) {
  add(p, add(el('div', 'row'), el('span', 'muted', k), el('span', '', safe(v))));
}
function metric(k, v) {
  return add(el('div', 'metric'), el('div', 'label', k), el('div', 'value', safe(v)));
}
function grid(p, items) {
  add(p, add(el('div', 'grid'), ...items.map((a) => metric(...a))));
}
function button(label, fn, cls = '', disabled = false) {
  const b = el('button', cls, label);
  b.onclick = fn;
  b.disabled = disabled;
  return b;
}
function actions(p, ...b) {
  add(p, add(el('div', 'actions'), ...b));
}
function raw(p, obj) {
  const d = el('details');
  add(d, el('summary', '', 'Raw API response'), el('pre', '', JSON.stringify(obj, null, 2)));
  add(p, d);
}
function download(scope) {
  location.href = '/api/export?scope=' + scope;
}
function go(tab) {
  active = tab;
  draw();
  if (tab === 'Analytics') loadHistory(true);
}
for (const t of tabs)
  add(
    $('nav'),
    button(t, () => go(t)),
  );
$('auth').onclick = () => {
  if (token) {
    token = '';
    sessionStorage.removeItem('studioKey');
  } else {
    const k = prompt('Enter the private control key shown in the server console');
    if (k) {
      token = k.trim();
      sessionStorage.setItem('studioKey', token);
    }
  }
  draw();
};
async function command(action, value, confirmation) {
  if (!token) {
    $('message').textContent = 'Unlock with the server control key first.';
    return;
  }
  if (confirmation && !confirm(confirmation)) return;
  pending = true;
  draw();
  try {
    const r = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-key': token },
      body: JSON.stringify({ action, value }),
    });
    const x = await r.json();
    if (!r.ok) throw Error(x.error);
    $('message').textContent = x.message;
  } catch (e) {
    $('message').textContent = e.message;
  } finally {
    pending = false;
    await refresh();
  }
}
function chart(rows, key, color, opts = {}) {
  const W = 600,
    H = 164,
    m = { l: 43, r: 12, t: 12, b: 29 };
  const w = W - m.l - m.r,
    h = H - m.t - m.b;
  const vals = rows.map((r) => r[key]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const p = el('div');
  if (!vals.length) {
    add(p, el('p', 'muted', 'Waiting for live samples.'));
    return p;
  }
  let min = opts.min ?? Math.min(...vals),
    max = opts.max ?? Math.max(...vals);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const from = rows[0].t,
    to = Math.max(rows[rows.length - 1].t, from + 1);
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'plot');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', key + ' over time');
  const s = (tag, attrs, text) => {
    const a = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    if (text != null) a.textContent = text;
    svg.append(a);
    return a;
  };
  for (let i = 0; i < 4; i++) {
    const y = m.t + (h * i) / 3;
    s('line', { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: '#2a4058' });
    s(
      'text',
      { x: m.l - 6, y: y + 4, 'text-anchor': 'end', fill: '#90a6bd', 'font-size': 10 },
      Number((max - ((max - min) * i) / 3).toFixed(1)),
    );
  }
  for (let i = 0; i < 3; i++) {
    const x = m.l + (w * i) / 2;
    s(
      'text',
      {
        x,
        y: H - 8,
        'text-anchor': i === 0 ? 'start' : i === 2 ? 'end' : 'middle',
        fill: '#90a6bd',
        'font-size': 10,
      },
      new Date(from + ((to - from) * i) / 2).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    );
  }
  let d = '',
    prev = false,
    px,
    py;
  for (const r of rows) {
    const v = r[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      prev = false;
      continue;
    }
    const x = m.l + ((r.t - from) / (to - from)) * w,
      y = m.t + h - ((v - min) / (max - min)) * h;
    if (prev && opts.step) d += ` H${x} V${y}`;
    else d += (prev ? ' L' : ' M') + x + ' ' + y;
    prev = true;
    px = x;
    py = y;
  }
  s('path', {
    d,
    fill: 'none',
    stroke: color,
    'stroke-width': 2.3,
    'stroke-linejoin': 'round',
  });
  if (px != null) s('circle', { cx: px, cy: py, r: 3, fill: color });
  add(p, svg);
  return p;
}
function eqPlot(eq) {
  const a = Object.entries(eq?.currentEqualization || {})
    .filter(([k, v]) => v?.frequency > 0 && Number.isFinite(v.gain))
    .sort((a, b) => a[1].frequency - b[1].frequency);
  const p = el('div');
  if (!a.length) return add(p, el('p', 'muted', 'No EQ data'));
  const W = 600,
    H = 190,
    ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'plot');
  const s = (tag, attrs, text) => {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    svg.append(n);
  };
  const x = (f) =>
      40 + ((Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20))) * 540,
    y = (g) => 85 - g * 11;
  for (const g of [-6, -3, 0, 3, 6]) {
    s('line', {
      x1: 40,
      x2: 580,
      y1: y(g),
      y2: y(g),
      stroke: g === 0 ? '#60758d' : '#263c55',
    });
    s('text', { x: 32, y: y(g) + 4, 'text-anchor': 'end', fill: '#90a6bd', 'font-size': 11 }, g);
  }
  for (const f of [20, 100, 1000, 10000, 20000]) {
    s('line', { x1: x(f), x2: x(f), y1: 19, y2: 151, stroke: '#263c55' });
    s(
      'text',
      { x: x(f), y: 174, 'text-anchor': 'middle', fill: '#90a6bd', 'font-size': 10 },
      f >= 1000 ? f / 1000 + 'k' : f,
    );
  }
  const line = (vals, c, dash) => {
    s('polyline', {
      points: vals.map((v) => x(v.f) + ',' + y(v.g)).join(' '),
      fill: 'none',
      stroke: c,
      'stroke-width': 2,
      'stroke-dasharray': dash || '',
    });
    for (const v of vals) s('circle', { cx: x(v.f), cy: y(v.g), r: 3, fill: c });
  };
  line(
    a.map(([k, v]) => ({ f: v.frequency, g: v.gain })),
    '#40dfd0',
  );
  const custom = a
    .filter(([k]) => Number.isFinite(eq.customEqualization?.[k]?.gain))
    .map(([k, v]) => ({ f: v.frequency, g: eq.customEqualization[k].gain }));
  if (custom.length) line(custom, '#b6a0ff', '5 4');
  add(
    p,
    svg,
    el(
      'p',
      'tiny muted',
      'Cyan: active band gains. Purple dashed: saved custom gains. Not measured acoustic response or calculated filter response.',
    ),
  );
  const b = el('div', 'eqbars');
  for (const [k, v] of a)
    add(b, add(el('div'), el('strong', '', v.gain + ' dB'), el('span', '', v.frequency + ' Hz')));
  add(p, b);
  return p;
}
function draw() {
  const root = $('page');
  root.replaceChildren();
  [...$('nav').children].forEach((b, i) => b.classList.toggle('active', tabs[i] === active));
  $('auth').textContent = token ? 'Lock' : 'Unlock';
  const d = state.devialet || {},
    r = state.roon || {},
    c = state.config || {},
    z = r.zone,
    s = d.source,
    i = s?.streamInfo,
    t = s?.source?.type,
    w = d.network?.interfaces?.find((x) => x.interface === 'wi-fi')?.wiFi,
    np = t === 'raat' ? z?.now_playing : null;
  const names = {
      raat: 'Roon / RAAT',
      tidalconnect: 'TIDAL Connect',
      optical: 'Vinyl / Optical',
      airplay2: 'AirPlay 2',
      chromecast: 'Chromecast',
      bluetooth: 'Bluetooth',
    },
    name = names[t] || t || 'No source';
  $('status').textContent =
    (d.online ? 'DEVIALET ONLINE' : 'DEVIALET OFFLINE') +
    ' / ' +
    (r.connected ? 'ROON CONNECTED' : 'ROON OFFLINE');
  $('footer').textContent =
    'Telemetry: ' +
    (d.updated ? new Date(d.updated).toLocaleTimeString() : 'waiting') +
    ' | Configuration: ' +
    (state.configAt ? new Date(state.configAt).toLocaleTimeString() : 'waiting') +
    ' | LAN only';
  const disabled = !token || pending || state.busy,
    rz = disabled || !z || z.outputs?.length !== 1;
  if (active === 'Overview') {
    const left = panel('Now playing', s?.playingState?.toUpperCase()),
      art = el('img', 'cover');
    art.alt = 'Album artwork';
    if (np?.image_key) {
      art.src = '/api/art/' + encodeURIComponent(np.image_key);
      art.onerror = () => {
        art.hidden = true;
      };
    } else art.hidden = true;
    add(
      left,
      add(
        el('div', 'now'),
        art,
        add(
          el('div'),
          el('div', 'track', np?.three_line?.line1 || name),
          el('div', 'sub muted', np?.three_line?.line2 || ''),
          el('p', 'muted', np?.three_line?.line3 || ''),
        ),
      ),
    );
    const b = el('div', 'bar'),
      fill = el('div');
    fill.style.width =
      (np?.length ? Math.max(0, Math.min(100, ((np.seek_position || 0) / np.length) * 100)) : 0) +
      '%';
    add(
      left,
      add(b, fill),
      add(
        el('div', 'between tiny muted'),
        el('span', '', np ? time(np.seek_position) : ''),
        el('span', '', np ? time(np.length) : ''),
      ),
    );
    row(left, 'Current source', name);
    row(left, 'Volume', d.volume?.volume == null ? null : d.volume.volume + '%');
    const right = panel('Incoming audio', 'LIVE');
    grid(right, [
      ['Sample rate', i?.samplingRate ? i.samplingRate / 1000 + ' kHz' : null],
      ['Bit depth', i?.bitDepth == null ? null : i.bitDepth + ' bit'],
      ['Codec', i?.codec?.toUpperCase()],
      ['Channels', i?.channels],
      ['Stream quality / raw', d.quality?.streamQuality],
      ['Wi-Fi RSSI', w?.signal == null ? null : w.signal + ' dBm'],
    ]);
    row(right, 'Origin', d.quality?.streamOrigin);
    row(right, 'Optical lock', t === 'optical' ? s?.streamLock : 'N/A');
    row(right, 'RAAT zone', r.phantomAvailable ? 'Available' : 'Missing');
    add(root, add(el('div', 'layout'), left, right));
    const signal = panel('Signal path', 'OBSERVED');
    const stages =
      t === 'optical'
        ? ['RT85 / Waxwing', 'Optical S/PDIF', 'Phantom input']
        : t === 'raat'
          ? ['Roon Server', 'RAAT / Wi-Fi', 'Phantom input']
          : ['Source', name, 'Phantom input'];
    const f = el('div', 'flow');
    stages.forEach((v, j) => {
      if (j) add(f, el('span', 'arrow', '\u2192'));
      add(f, el('div', 'node', v));
    });
    add(signal, f);
    row(signal, 'Rendering mode', c.rendering?.renderingMode);
    row(signal, 'EQ preset', c.eq?.preset);
    row(signal, 'Power', d.power?.powerState);
    row(signal, 'API poll duration', d.pollMs == null ? null : d.pollMs + ' ms');
    add(root, signal);
    const e = panel('Equalizer / configuration', 'READBACK');
    add(e, eqPlot(c.eq));
    add(root, e);
  }
  if (active === 'Analytics') {
    const p = panel('Telemetry history', 'LOCAL');
    actions(
      p,
      ...[0.25, 1, 6, 24].map((v) =>
        button(
          v === 0.25 ? '15 min' : v + ' h',
          () => {
            hours = v;
            loadHistory(true);
          },
          hours === v ? 'primary' : '',
        ),
      ),
    );
    add(
      p,
      el(
        'p',
        'tiny muted',
        'Samples collected about every 5 seconds while server is running. Gaps are not interpolated. Long windows are downsampled.',
      ),
    );
    add(root, p);
    const g = el('div', 'chart-grid');
    for (const [label, k, col, opt] of [
      ['StreamQuality / raw', 'quality', '#40dfd0', { step: true }],
      ['Wi-Fi RSSI / dBm', 'rssi', '#78aaff', {}],
      ['API poll / ms', 'poll', '#ffb877', {}],
      ['Sample rate / Hz', 'rate', '#b6a0ff', { step: true }],
      ['Bit depth / bit', 'bits', '#40dfd0', { step: true }],
    ]) {
      const x = panel(label);
      add(x, chart(hist.rows, k, col, opt));
      add(g, x);
    }
    add(root, g);
    const ev = panel('Source / connectivity / command events');
    for (const e of hist.events.slice(-30).reverse())
      add(
        ev,
        el('div', 'event', new Date(e.t).toLocaleTimeString() + ' | ' + e.kind + ' | ' + e.detail),
      );
    add(root, ev);
  }
  if (active === 'Devialet') {
    const p = panel('Sound profiles / per rendering mode', 'CONFIGURATION');
    actions(
      p,
      ...['neutral', 'music', 'movie', 'podcast'].map((v) =>
        button(
          v,
          () => {
            mode = v;
            draw();
          },
          mode === v ? 'primary' : '',
        ),
      ),
    );
    const eq = c[mode + '.equalizer'];
    row(p, 'Preset', eq?.preset);
    row(p, 'Enabled', eq?.enabled);
    add(p, eqPlot(eq));
    for (const k of ['loudness', 'bassReducer', 'adaptiveVolumeLevel'])
      row(p, k, c[mode + '.' + k]);
    add(
      p,
      el(
        'p',
        'notice',
        'DSP write payloads for DOS 3.2.9 are not yet verified. This screen shows real configuration and exports it; editing is intentionally disabled.',
      ),
    );
    actions(
      p,
      button('Export Devialet profile JSON', () => download('devialet'), 'primary'),
    );
    raw(p, eq);
    add(root, p);
    const a = panel('System configuration');
    for (const k of [
      'rendering',
      'balance',
      'night',
      'neutral',
      'latency',
      'led',
      'power',
      'bluetooth',
    ])
      row(a, k, c[k]);
    raw(a, c.system);
    raw(a, c.devices);
    raw(a, c.sources);
    add(root, a);
    const m = panel('Maintenance', 'MANUAL');
    actions(
      m,
      button(
        'Restart Phantom stereo',
        () => command('restart', 'CONFIRM', 'Restart both speakers and interrupt playback?'),
        'danger',
        disabled,
      ),
    );
    add(
      m,
      el(
        'p',
        'tiny muted',
        'Restart endpoint previously tested on this system. No factory reset or automatic restart.',
      ),
    );
    add(root, m);
  }
  if (active === 'Roon') {
    const p = panel('Phantom zone', 'CONFIGURATION');
    row(p, 'Zone', z?.display_name);
    row(p, 'State', z?.state);
    row(p, 'Queue items', z?.queue_items_remaining);
    row(p, 'Queue time remaining', time(z?.queue_time_remaining));
    const st = z?.settings || {};
    row(p, 'Shuffle', st.shuffle);
    row(p, 'Auto Radio', st.auto_radio);
    row(p, 'Repeat', st.loop);
    actions(
      p,
      ...['previous', 'play', 'pause', 'stop', 'next'].map((v) =>
        button(
          v,
          () => command('transport', v),
          '',
          rz || (v !== 'stop' && !z?.['is_' + v + '_allowed']),
        ),
      ),
    );
    actions(
      p,
      button(
        'Shuffle ' + (st.shuffle ? 'off' : 'on'),
        () => command('settings', { shuffle: !st.shuffle }),
        '',
        rz,
      ),
      button(
        'Radio ' + (st.auto_radio ? 'off' : 'on'),
        () => command('settings', { auto_radio: !st.auto_radio }),
        '',
        rz,
      ),
      button('Repeat: off', () => command('settings', { loop: 'disabled' }), '', rz),
      button('Repeat: all', () => command('settings', { loop: 'loop' }), '', rz),
      button('Repeat: one', () => command('settings', { loop: 'loop_one' }), '', rz),
    );
    const vol = z?.outputs?.[0]?.volume;
    row(p, 'Roon volume', vol?.value);
    const inp = el('input');
    inp.type = 'number';
    inp.min = String(vol?.min ?? 0);
    inp.max = '50';
    inp.step = '1';
    inp.value = String(Math.min(vol?.value ?? 20, 50));
    inp.setAttribute('aria-label', 'Volume percent, maximum 50');
    inp.style.cssText =
      'width:78px;padding:10px;background:#12253c;border:1px solid #34516e;border-radius:8px';
    inp.disabled = rz;
    actions(
      p,
      inp,
      button(
        'Set volume',
        () => command('volume', Number(inp.value), 'Set Phantom volume to ' + inp.value + '%?'),
        '',
        rz,
      ),
      button('Mute', () => command('mute', 'mute'), '', rz),
      button('Unmute', () => command('mute', 'unmute'), '', rz),
    );
    actions(
      p,
      button('Export Roon zone JSON', () => download('roon'), 'primary'),
    );
    add(
      p,
      el(
        'p',
        'tiny muted',
        'Controls target the known Phantom output only. Grouped zones are blocked. Maximum volume set to 50% as a local safety limit. No MUSE DSP editing via public API.',
      ),
    );
    add(root, p);
    const q = panel('Discovered zones', 'READ ONLY');
    for (const v of r.zones || []) row(q, v.display_name, v.state);
    raw(q, z);
    add(root, q);
  }
  if (active === 'Automation') {
    const p = panel('Manual combined workflows', 'CONTROL');
    row(p, 'Release Roon output', 'Stop / release audio device');
    actions(
      p,
      button(
        'Release for TIDAL / Vinyl',
        () =>
          command(
            'release',
            null,
            'Stop Roon on Phantom and release its audio output? Then start the other source manually.',
          ),
        'primary',
        rz,
      ),
    );
    row(p, 'Recover RAAT', 'Stop Phantom Roon zone if present, then reboot');
    actions(
      p,
      button(
        'Run recovery',
        () =>
          command(
            'recover',
            'CONFIRM',
            'Stop Phantom Roon playback and reboot the speakers? Other active audio sources are blocked.',
          ),
        'danger',
        disabled,
      ),
    );
    add(
      p,
      el(
        'p',
        'notice',
        'Manual actions only. Source switching, rollback and automatic recovery are not enabled. Recovery acceptance does not prove RAAT is restored.',
      ),
    );
    actions(
      p,
      button('Export combined snapshot', () => download('both'), 'primary'),
    );
    add(root, p);
  }
}
async function loadHistory(force = false) {
  if (!force && Date.now() - lastHistory < 10000) return;
  lastHistory = Date.now();
  try {
    const r = await fetch('/api/history?hours=' + hours, { cache: 'no-store' });
    if (r.ok) {
      hist = await r.json();
      if (active === 'Analytics') draw();
    }
  } catch {}
}
async function refresh() {
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) throw Error('HTTP ' + r.status);
    state = await r.json();
    if (active !== 'Roon' || document.activeElement?.tagName !== 'INPUT') draw();
    if (active === 'Analytics') loadHistory();
  } catch (e) {
    $('status').textContent = 'STALE / CONNECTION LOST';
    $('footer').textContent = 'Displayed values may be stale';
  } finally {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 3500);
  }
}
draw();
refresh();
