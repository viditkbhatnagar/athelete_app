/* ===== a store of your own, and numbers that arrive by themselves =====
   In Claude, the page keeps its numbers in the person's account. On its own address it can use the small private store that comes with
   it (api/ and lib/), opened with a key. An app on the iPhone sends new numbers to that store a few times a day. */
const KEY = 'dashboard-key';
const keyOf = () => {
  try {
    return localStorage.getItem(KEY) || '';
  } catch (e) {
    return '';
  }
};
const ask = (name, method = 'GET', value, key = keyOf()) =>
  fetch('api/doc?n=' + name, {
    method,
    cache: 'no-store',
    headers: { authorization: 'Bearer ' + key },
    body: value === undefined ? undefined : JSON.stringify(value),
  });
/* the few calls the page makes on its Claude storage, answered by this store */
const looks = [];
const ownStore = {
  doc(path) {
    const name = path.split('/').pop(),
      call = async (method, value) => {
        const r = await ask(name, method, value);
        if (!r.ok) throw Object.assign(new Error('store ' + r.status), { code: r.status >= 500 ? 'unavailable' : 'refused' });
        return r.json();
      },
      doc = {
        async get() {
          const v = await call('GET'); // null when nothing is saved under this name
          return { exists: !!v, data: () => v ?? undefined, metadata: { fromCache: false } };
        },
        set: v => call('PUT', v),
        delete: () => call('DELETE'),
        onSnapshot(ok, no) {
          const look = () => doc.get().then(ok).catch(no);
          looks.push(look);
          look();
        },
      };
    return doc;
  },
};
let looked = 0;
function lookAgain() {
  if (document.visibilityState !== 'visible' || Date.now() - looked < 3e5) return;
  looked = Date.now();
  looks.forEach(f => f());
}
/* opens the store if this device has a key that works */
async function openOwn() {
  if (!keyOf()) return null;
  const r = await ask('settings').catch(() => null);
  if (r?.ok) {
    looked = Date.now();
    document.addEventListener('visibilitychange', lookAgain);
    return ownStore;
  }
  S.cloudNote =
    r?.status === 401
      ? 'The key saved on this device no longer opens your dashboard. Connect it again in Setup.'
      : 'Your saved dashboard can’t be reached right now, so this is the copy on this device.';
  return null;
}
function askKey() {
  loadBox(
    `<h2 style="font-size:20px;font-weight:600">Connect this device</h2><p>If this is your dashboard, its key opens all of it here. You only do this once on each device.</p><form id="keyform" style="display:grid;gap:14px"><input type="text" name="username" value="dashboard" autocomplete="username" hidden><label class="fld">Your key<input type="password" id="key" name="password" autocomplete="current-password" autocapitalize="characters" spellcheck="false" required></label><p class="fine" id="keymsg" aria-live="polite">The key stays in this browser.</p><div class="do"><button class="btn">Connect</button><button type="button" class="btn q" data-do="cancel">Close</button></div></form>`,
  );
  $('#keyform').onsubmit = async e => {
    e.preventDefault();
    const key = $('#key')
        .value.toUpperCase()
        .replace(/[^A-Z0-9]/g, ''),
      say = $('#keymsg'),
      r = await ask('settings', 'GET', undefined, key).catch(() => null);
    say.className = 'err';
    if (r?.status === 401) return (say.textContent = 'That key doesn’t open this dashboard. Check it and try again.');
    if (!r?.ok)
      return (say.textContent = r
        ? 'This site has no private store yet. Its README says how to add one.'
        : 'No connection. Try again in a moment.');
    localStorage.setItem(KEY, key);
    S.set.at = Math.min(S.set.at, 1); // the choices saved with the dashboard win over the ones made on this device
    await disk.set('settings', S.set);
    location.reload();
  };
  $('#key').focus();
}
async function give(b) {
  const was = b.textContent;
  await navigator.clipboard.writeText(b.dataset.what === 'url' ? location.origin + '/api/health' : 'Bearer ' + keyOf()).then(
    () => (b.textContent = 'Copied'),
    () => (b.textContent = 'Could not copy'),
  );
  setTimeout(() => (b.textContent = was), 2500);
}
async function disconnect() {
  localStorage.removeItem(KEY);
  for (const k of ['data', 'hist', 'swing', 'ticks', 'live', 'settings']) await disk.del(k);
  location.reload();
}

/* ---------- new numbers, laid over the export ---------- */
const LIVE = ['live-days', 'live-workouts'];
function liveOf(docs = S.live) {
  const [a, b] = LIVE.map(n => docs?.[n]);
  return a || b ? { at: Math.max(a?.at || 0, b?.at || 0), days: a?.days || {}, list: b?.list || [], curve: b?.curve || {} } : null;
}
/* The export is the better record of every finished day it covers, so only its last day and the days after it can change. */
function withLive(d, live, today = nowDay()) {
  if (!live) return d;
  const s0 = dn(d.start),
    cut = dn(d.end) - s0,
    seen = [...Object.keys(live.days), ...live.list.map(s => s.d)].map(x => dn(x) - s0),
    n = Math.max(cut, Math.min(today - s0, Math.max(cut, ...seen))) + 1,
    col = {};
  for (const k of new Set([...Object.keys(d.col), ...Object.values(live.days).flatMap(o => Object.keys(o))])) {
    const c = (col[k] = Array.from({ length: n }, (_, i) => d.col[k]?.[i] ?? null));
    for (const day in live.days) {
      const i = dn(day) - s0,
        v = live.days[day][k];
      if (v != null && i >= 0 && i < n && (i >= cut || c[i] == null)) c[i] = v;
    }
  }
  /* the rings' goals aren't sent, so the last ones known carry on */
  for (const k of ['moveG', 'exG', 'standG']) if (col[k]) for (let i = Math.max(1, cut); i < n; i++) col[k][i] ??= col[k][i - 1];
  /* only a watch measures these, so a new day with one of them is a day the watch was worn */
  const worn = Object.keys(live.days)
      .filter(x => dn(x) - s0 > cut && dn(x) - s0 < n && ['hrv', 'rhr', 'ex', 'asleep'].some(k => live.days[x][k] != null))
      .sort(),
    newest = kind => d.sources.filter(s => s.kind === kind && s.last).sort((a, b) => (a.last < b.last ? 1 : -1))[0],
    watch = newest('watch'),
    sources = d.sources.map(s => (s === watch && worn.length ? { ...s, last: worn.at(-1), days: s.days + worn.length } : s));
  const fresh = live.list.filter(s => {
    const i = dn(s.d) - s0;
    return i >= cut && i < n && !d.sessions.some(x => x.ty === s.ty && Math.abs(x.t - s.t) < 120);
  });
  return {
    ...d,
    ...{ col, sources, live: live.at, end: isoOf(s0 + n - 1) },
    ...{ sessions: [...d.sessions, ...fresh], curve: { ...live.curve, ...d.curve } },
    pulled: live.at > Date.parse(d.pulled) ? new Date(live.at).toISOString() : d.pulled,
  };
}

/* ---------- Setup > Daily pickup ---------- */
const dayAt = at => Math.floor((at - new Date(at).getTimezoneOffset() * 6e4) / DAYMS),
  sentAt = at => {
    const ago = nowDay() - dayAt(at),
      t = new Date(at);
    return `${ago < 1 ? 'today' : ago === 1 ? 'yesterday' : 'on ' + dDay(dayAt(at))} at ${clock(t.getHours() * 60 + t.getMinutes())}`;
  };
const PHONE_APP = 'https://apps.apple.com/app/id1115567069';
/* A link that opens the iPhone app with an automation filled in. It holds the key, so it is only ever made on a connected device. */
function pickupLink(kind) {
  const sleep = { aggregatedata: 'true', interval: 'days', aggregatesleep: 'true' },
    detail = { includeroutes: 'false', includeworkoutmetadata: 'true', workoutsmetadatainterval: 'minutes' },
    parts = {
      url: location.origin + '/api/health',
      name: kind === 'workouts' ? 'Dashboard workouts' : 'Dashboard daily numbers',
      datatype: kind,
      ...{ format: 'json', exportversion: 'v2', period: 'previous7days' },
      ...(kind === 'workouts' ? detail : sleep),
      ...{
        syncinterval: 'hours',
        syncquantity: '3',
        enabled: 'true',
        notifyonupdate: 'false',
        notifywhenrun: 'false',
        batchrequests: 'false',
      },
    };
  return `com.HealthExport://automation?${Object.entries(parts)
    .map(([k, v]) => k + '=' + encodeURIComponent(v))
    .join('&')}&headers=Authorization,${encodeURIComponent('Bearer ' + keyOf())}`;
}
function pickupPanel() {
  if (window.claude) return '';
  if (!cloud.own)
    return `<section class="sec" id="sec-pickup"><h3>Connect this device</h3><p class="hint">If this is your dashboard, its key shows all of it here and keeps it up to date from your iPhone.</p><button type="button" class="btn q s" style="justify-self:start" data-do="key">Enter my key</button></section>`;
  const at = liveOf()?.at,
    phone = /iPhone|iPad/.test(navigator.userAgent);
  return `<section class="sec" id="sec-pickup"><h3>Daily pickup</h3><p class="hint">${at ? `Your iPhone last sent numbers ${sentAt(at)}. If nothing arrives for a day or two, open Health Auto Export once: iOS sometimes pauses it.` : 'Nothing has arrived from your iPhone yet.'}</p><details ${at ? '' : 'open'}><summary>Setting up the iPhone</summary><ol class="steps"><li><span>On your iPhone, get <a href="${PHONE_APP}" target="_blank" rel="noopener">Health Auto Export</a> and let it read everything in Health. Sending by itself is part of its paid plan, which starts with a free trial.</span></li><li><span>${phone ? 'Tap both buttons below. Each opens the app with everything filled in, for you to save.' : 'Open this page in Safari on that iPhone, add it to the Home Screen, and connect it there with the same key. Two buttons appear here that set the app up for you.'}</span></li><li><span>That’s all. New numbers arrive a few times a day, while the iPhone is unlocked.</span></li></ol>${phone ? `<div class="do"><a class="btn s" href="${esc(pickupLink('healthMetrics'))}">Add daily numbers</a><a class="btn s" href="${esc(pickupLink('workouts'))}">Add workouts</a></div><details class="more"><summary>If a button does nothing</summary><p class="fine">Add two REST API automations in the app yourself, one for Health Metrics grouped by day and one for Workouts without routes. Both use JSON version 2, the previous 7 days, this address, and a header named Authorization.</p><div class="do"><button type="button" class="btn q s" data-do="give" data-what="url">Copy the address</button><button type="button" class="btn q s" data-do="give" data-what="head">Copy the header’s value</button></div></details>` : ''}</details><label class="li"><span class="x">Show new tennis on the public page<small>Date, length, distance, energy, heart rate and shots. Nothing else is ever public</small></span><input type="checkbox" class="sw" data-open ${S.set.open ? 'checked' : ''}></label><button type="button" class="btn q s" style="justify-self:start" data-do="disconnect">Disconnect this device</button></section>`;
}
