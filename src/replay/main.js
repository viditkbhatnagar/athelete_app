// The replay window: picks a session, plays its shots one after another and lets him go to any of them.
import css from './replay.css';
import { explain, MODEL } from './coach.js';
import { filmList } from './film.js';
import { GROUND } from './court.js';
import { NAMES, shotList, USUAL } from './rally.js';
import { KIT, Stage, VIEWS } from './stage.js';
import { Sound } from './sound.js';

const GROUPS = {
    forehand: ['Forehand', ['forehand'], '#338ced'],
    backhand: ['Backhand', ['backhand'], '#e76624'],
    slice: ['Slice', ['slice'], '#00a888'],
    serve: ['Serve', ['serve'], '#d28e05'],
    net: ['At the net', ['volley', 'backvolley', 'overhead'], '#e24d8b'],
  },
  groupOf = kind => Object.keys(GROUPS).find(g => GROUPS[g][1].includes(kind)),
  RATES = [0.25, 0.5, 1, 2],
  LEAD = { serve: 3.25 },
  leadOf = kind => LEAD[kind] ?? 1.35,
  esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  int = v => Math.round(v).toLocaleString('en-US'),
  ICONS = {
    play: '<path d="M8 5.5v13l10.500-6.500z" fill="currentColor"/>',
    pause: '<path d="M8 5.500h3v13H8zM13.500 5.500h3v13h-3z" fill="currentColor"/>',
    back: '<path d="M17 6v12l-8.500-6z" fill="currentColor"/><path d="M7 6v12"/>',
    on: '<path d="M7 6v12l8.500-6z" fill="currentColor"/><path d="M17 6v12"/>',
    left: '<path d="m14.500 6-6 6 6 6"/>',
    right: '<path d="m9.500 6 6 6-6 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    again: '<path d="M5 12a7 7 0 0 1 12-4.900L19.500 9.500M19.500 4.500v5h-5M19 12a7 7 0 0 1-12 4.900L4.500 14.500M4.500 19.500v-5h5"/>',
    list: '<path d="M9 7h11M9 12h11M9 17h11M4.500 7h.01M4.500 12h.01M4.500 17h.01"/>',
    tune: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
    sound: '<path d="M4.500 9.500v5h3.500l4.500 4v-13l-4.500 4zM16 9a4.500 4.500 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4.500 9.500v5h3.500l4.500 4v-13l-4.500 4zM16.500 9.500l5 5M21.500 9.500l-5 5"/>',
    coach: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.600"/><path d="M12 12h.01"/>',
  },
  ic = k =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>`;

/* the rallies that were read from a video of him: the one session where every shot is his own */
const FILM = { id: 'film', label: 'From your video' };
function filmed() {
  const list = filmList(),
    n = list.shots.length;
  return {
    s: {
      id: FILM.id,
      hour: 20,
      month: 11,
      sum: `${n} shots in ${list.rallies.length} rallies`,
      src: `Read from your own video: where you met each ball, how it came and left, and how you moved. ${n - list.shots.filter(x => x.seen).length} of the ${n} flights were partly out of the picture and join what was seen before and after. Speeds are within about a tenth. The other player’s place is worked out from the ball.`,
    },
    list,
  };
}

/* box: the dialog. o: {sessions, id, full(id), set, save(set), base, still, coach} */
export function open(box, o) {
  const small = Math.min(screen.width, screen.height) < 700,
    sessions = [...o.sessions, FILM],
    choice = {
      hand: 'right',
      height: null,
      kit: 'teal',
      ground: 'home',
      doubles: null, // as the session was, unless he sets it
      ...o.set,
      mix: { ...USUAL.mix, ...o.set?.mix },
      kmh: { ...USUAL.kmh, ...o.set?.kmh },
    },
    state = { rally: 0, t: 0, n: 1, playing: false, rate: 1, only: null, again: false, view: 'court', closed: false, until: 0 };
  let s, list, shots, stage, sound;
  if (!document.getElementById('rp-css')) {
    const e = document.createElement('style');
    e.id = 'rp-css';
    e.textContent = css;
    document.head.append(e);
  }
  const years = {};
  for (const x of o.sessions) (years[x.year] ||= []).push(x);
  box.innerHTML = `<div class="rp wait">
    <canvas class="rp-view" role="img" aria-label="Tennis court with both players"></canvas>
    <div class="rp-fade on" role="status"><p>Setting up the court…</p></div>
    <header class="rp-top">
      <div class="rp-pick"><button type="button" data-k="older" aria-label="Session before this one">${ic('left')}</button><select aria-label="Session"><optgroup label="Filmed"><option value="${FILM.id}">${FILM.label}</option></optgroup>${Object.keys(
        years,
      )
        .sort((a, b) => b - a)
        .map(
          y =>
            `<optgroup label="${y}">${years[y]
              .slice()
              .reverse()
              .map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`)
              .join('')}</optgroup>`,
        )
        .join(
          '',
        )}</select><button type="button" data-k="newer" aria-label="Session after this one">${ic('right')}</button><p class="rp-sum"></p></div>
      <div class="rp-tools"><button type="button" data-k="sound" aria-pressed="false" aria-label="Sound" title="Sound">${ic('mute')}</button><button type="button" data-k="tune" aria-expanded="false" title="Your game">${ic('tune')}<span>Your game</span></button><button type="button" data-k="list" aria-expanded="false" title="All shots">${ic('list')}<span>All shots</span></button><button type="button" data-k="coach" aria-expanded="false" title="Coach">${ic('coach')}<span>Coach</span></button><button type="button" data-k="close" aria-label="Close">${ic('close')}</button></div>
    </header>
    <div class="rp-now"><p class="kind"></p><p class="fast"><span>about</span><b></b><span>km/h</span></p><p class="when"></p></div>
    <aside class="rp-side" hidden></aside>
    <footer class="rp-bar">
      <div class="rp-time"><canvas aria-hidden="true"></canvas><input type="range" min="1" step="1" aria-label="Shot"></div>
      <div class="rp-keys">
        <div class="rp-play"><button type="button" data-k="back" aria-label="Shot before">${ic('back')}</button><button type="button" class="go" data-k="play" aria-label="Play">${ic('play')}</button><button type="button" data-k="on" aria-label="Next shot">${ic('on')}</button><button type="button" data-k="again" aria-pressed="false" title="Repeat this shot" aria-label="Repeat this shot">${ic('again')}</button></div>
        <div class="rp-seg" role="group" aria-label="Speed">${RATES.map(r => `<button type="button" data-rate="${r}" aria-pressed="${r === 1}">${r}×</button>`).join('')}</div>
        <div class="rp-seg wide" role="group" aria-label="Camera">${Object.entries(VIEWS)
          .map(([k, n]) => `<button type="button" data-view="${k}" aria-pressed="${k === 'court'}">${n}</button>`)
          .join('')}</div>
      </div>
    </footer>
  </div>`;
  const $ = q => box.querySelector(q),
    rp = $('.rp'),
    canvas = $('.rp-view'),
    fade = $('.rp-fade'),
    side = $('.rp-side'),
    range = $('.rp-time input'),
    ticks = $('.rp-time canvas'),
    now = $('.rp-now'),
    pick = $('.rp-pick select'),
    key = k => $(`[data-k="${k}"]`);

  /* ---- a session ---- */
  async function take(id, n = 1) {
    state.busy = true;
    fade.classList.add('on');
    if (id === FILM.id) ({ s, list } = filmed());
    else {
      s = await o.full(id);
      list = shotList(s, { ...choice, doubles: choice.doubles ?? !!s.doubles });
    }
    shots = list.shots;
    const at = sessions.findIndex(x => x.id === id);
    pick.value = id;
    key('older').disabled = at < 1;
    key('newer').disabled = at > sessions.length - 2;
    $('.rp-sum').textContent = s.sum;
    range.max = shots.length;
    if (state.only && !shots.some(x => groupOf(x.kind) === state.only)) state.only = null;
    if (!stage) {
      await new Promise(done => setTimeout(done, 30)); // lets the window appear first
      stage = new Stage(canvas, { small });
      stage.view = state.view;
    }
    await stage.set(list, {
      height: (choice.height || s.height || 183) / 100,
      left: choice.hand === 'left' && !list.film,
      kit: choice.kit,
      hour: s.hour,
      month: s.month,
      ground: choice.ground,
      at: o.base,
    });
    if (state.closed) return stage.dispose();
    rp.classList.remove('wait');
    size();
    state.busy = false;
    show(Math.min(n, shots.length));
    if (!side.hidden) panel(side.dataset.is);
    stripe();
  }
  /* ---- where the replay is ---- */
  const queue = () => (state.only ? shots.filter(x => groupOf(x.kind) === state.only) : shots),
    hitOf = n => {
      const shot = shots[n - 1],
        r = stage.rally(shot.rally);
      return r.plan.hits.find(h => h.shot === n);
    };
  function show(n, { play } = {}) {
    n = Math.min(Math.max(1, n), shots.length);
    const shot = shots[n - 1],
      cut = shot.rally !== state.rally || !stage.now;
    state.rally = shot.rally;
    const h = hitOf(n),
      first = list.rallies[shot.rally].from === n - 1;
    state.t = Math.max(0, h.t - (first && list.rallies[shot.rally].opens !== 'me' ? 2.6 : leadOf(shot.kind)));
    state.n = n;
    state.end = h.t + Math.min(1.5, (h.flight.hits[0]?.t ?? 1) + 0.35);
    if (cut) stage.eye = null;
    if (play != null) playing(play);
    fade.classList.remove('on');
    label();
    draw(0);
    wake();
  }
  const step = d => {
    const q = queue(),
      i = q.findIndex(x => x.n >= state.n);
    const at = i < 0 ? q.length - 1 : q[i].n === state.n || d < 0 ? i + d : i;
    if (q[at]) show(q[at].n);
  };
  function playing(on) {
    state.playing = on;
    key('play').innerHTML = ic(on ? 'pause' : 'play');
    key('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
    if (on) {
      stage?.gl && wake();
      sound?.wake();
    }
  }
  const nextRally = async () => {
    if (state.busy) return;
    state.busy = true;
    const q = state.only ? queue().find(x => x.n > state.n) : shots[list.rallies[state.rally + 1]?.from ?? -1];
    if (!q) {
      playing(false);
      state.busy = false;
      return;
    }
    const cut = q.rally !== state.rally;
    if (cut && !o.still) {
      fade.classList.add('on', 'quick');
      await new Promise(done => setTimeout(done, 170));
    }
    state.busy = false;
    if (state.closed) return;
    show(q.n);
    setTimeout(() => fade.classList.remove('quick'), 260);
  };
  /* the shot on show: from half a second before he hits it until the next one */
  function current() {
    const r = stage.rally(state.rally);
    let h = null;
    for (const x of r.plan.hits) if (x.who === 'me' && (!h || x.t - 0.55 <= state.t)) h = x;
    return h.shot;
  }
  function label() {
    const shot = shots[state.n - 1];
    now.querySelector('.kind').textContent = shot.kind === 'serve' ? (shot.second ? 'Second serve' : 'First serve') : NAMES[shot.kind];
    now.querySelector('b').textContent = int(shot.kmh);
    const beat = s.beat?.(shot.at);
    now.querySelector('.when').textContent = [
      `Shot ${int(shot.n)} of ${s.about ? 'about ' : ''}${int(shots.length)}`,
      `minute ${Math.floor(shot.at / 60) + 1}`,
      beat && `${beat} bpm`,
    ]
      .filter(Boolean)
      .join(', ');
    now.style.setProperty('--c', GROUPS[groupOf(shot.kind)][2]);
    coach();
    range.value = shot.n;
    range.setAttribute('aria-valuetext', `Shot ${shot.n}, ${NAMES[shot.kind]}, about ${int(shot.kmh)} km/h`);
    range.style.setProperty('--at', `${((shot.n - 1) / Math.max(1, shots.length - 1)) * 100}%`);
    const was = side.querySelector('[aria-current]');
    if (side.dataset.is === 'list' && !side.hidden) {
      was?.removeAttribute('aria-current');
      const row = side.querySelector(`[data-n="${shot.n}"]`);
      row?.setAttribute('aria-current', 'true');
      if (row) {
        const ol = row.closest('ol');
        ol.scrollTop = row.parentNode.offsetTop - ol.clientHeight * 0.4;
      }
    }
  }

  /* ---- the coach: what the ball asked for, beside what he played ---- */
  const ROWS = [
    ['speed', 'Speed'],
    ['lift', 'Upward angle'],
    ['side', 'Direction'],
    ['deep', 'Lands past the net'],
    ['in', 'Goes in'],
    ['run', 'Other player runs'],
    ['win', 'Wins the point'],
  ];
  /* the coach asked again 100 times, each time with other assumptions about scatter, running and position */
  const certain = ([same, lo, hi]) =>
    `With other assumptions about how much your shots scatter, how fast people run and what a short ball costs, the coach kept this target in ${same} of 100 tries${
      same < 50 ? ', so take the direction lightly' : ''
    }. The depth it asked for lay between ${lo.toFixed(1)} and ${hi.toFixed(1)} m past the net in most of them.`;
  function coach() {
    const on = side.dataset.is === 'coach' && !side.hidden;
    if (!stage?.now && !on) return;
    if (!on) return stage.hint(null);
    const shot = shots[state.n - 1];
    if (!list.film) {
      /* his recorded sessions were doubles, and rebuilt from totals: nothing there is his to be judged */
      stage.hint(null);
      side.innerHTML = `<div class="rp-coach" tabindex="-1"><h2>Coach</h2><p>The coach works on the rallies from your video, where every shot is really yours. Your recorded sessions were doubles, and it only knows one against one.</p><button type="button" class="rp-text" data-take="${FILM.id}">Open your filmed shots</button></div>`;
      return wake();
    }
    const h = hitOf(state.n),
      a = stage.advice(shot.rally, h);
    stage.hint(h, a);
    const x = a && explain(a, stage.o.height),
      most = (o.coach?.most || []).slice(0, 6),
      sure = x && o.coach?.sure?.[shot.n],
      line = (c, t, p) => `<section style="--c:${c}"><h3>${t}</h3><p>${esc(p)}</p></section>`,
      table = x && (x.table.played ? ['played', 'best'] : ['best']);
    side.innerHTML = `<div class="rp-coach" tabindex="-1"><h2>Shot ${int(shot.n)}</h2>${
      !x
        ? `<p>${shot.feed ? 'You dropped this ball yourself, so there was nothing to answer.' : 'There is no advice for this one.'} Go on to the next shot.</p>`
        : `${line('#fff', 'You played', x.you)}${line('#8df06a', x.fine ? 'Best choice' : 'Better', x.needed)}
      <table><thead><tr><td></td>${table.map(k => `<th scope="col">${k === 'played' ? 'You' : x.fine ? 'Next best' : 'Better'}</th>`).join('')}</tr></thead><tbody>${ROWS.map(
        ([k, n]) => `<tr><th scope="row">${n}</th>${table.map(c => `<td>${esc(x.table[c][k])}</td>`).join('')}</tr>`,
      ).join('')}</tbody></table>
      <section><h3 class="plain">Why</h3><ul>${x.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></section>
      ${x.timing ? `<section><h3 class="plain">When to meet it</h3><p>${esc(x.timing)}</p></section>` : ''}
      ${sure ? `<section><h3 class="plain">How sure is this?</h3><p>${esc(certain(sure))}</p></section>` : ''}`
    }
      ${most.length ? `<section><h3 class="plain">Where you could gain most</h3><div class="rp-chips">${most.map(n => `<button type="button" data-n="${n}" aria-pressed="${n === shot.n}">Shot ${n}</button>`).join('')}</div></section>` : ''}
      <p class="note">Advice from a model, not a measurement. It plays every choice ${MODEL.tries} times with the scatter it assumes for your shots and counts how often it goes in, how far the other player runs and where it leaves you.</p></div>`;
    wake();
  }

  /* ---- drawing ---- */
  let last = 0,
    asked = false,
    slow = 0,
    dense = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
  const wake = (ms = 900) => {
    state.until = Math.max(state.until, performance.now() + ms);
    if (!asked && !state.closed) {
      asked = true;
      last = 0;
      requestAnimationFrame(tick);
    }
  };
  function tick(at) {
    asked = false;
    if (state.closed) return;
    const real = last ? (at - last) / 1000 : 1 / 60,
      dt = Math.min(0.12, real); // real time, unless the page was asleep
    last = at;
    if (stage?.now && !state.busy) {
      if (state.playing) advance(dt * state.rate);
      if (!state.busy) draw(dt);
      /* on a slow device fewer dots keep the motion smooth */
      slow = real > 0.034 && real < 0.3 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 25 && dense > 0.8) {
        dense = Math.max(0.8, dense * 0.8);
        slow = 0;
        size();
      }
    }
    if (state.playing || performance.now() < state.until) {
      asked = true;
      requestAnimationFrame(tick);
    }
  }
  function advance(d) {
    const from = state.t,
      r = stage.rally(state.rally);
    state.t += d;
    if (sound?.on) sound.between(r.plan, from, state.t, state.rate);
    if (state.again && state.t > state.end) return show(state.n);
    if (state.only && !state.again && state.t > state.end) return nextRally();
    if (state.t >= r.plan.end) return nextRally();
    if (state.only || state.again) return;
    const n = current();
    if (n !== state.n) {
      state.n = n;
      const h = hitOf(n);
      state.end = h.t + Math.min(1.5, (h.flight.hits[0]?.t ?? 1) + 0.35);
      label();
    }
  }
  function draw(dt) {
    stage.pose(state.rally, state.t);
    stage.draw(dt);
  }
  function size() {
    const w = rp.clientWidth,
      h = rp.clientHeight;
    if (!w || !h || !stage) return;
    const bar = h - $('.rp-bar').offsetTop, // from the top of the controls to the bottom of the screen
      over = !side.hidden && side.offsetWidth < w * 0.6; // beside the court, not on top of it
    rp.style.setProperty('--bar', bar + 'px');
    stage.pad = {
      top: w < 700 ? 84 : 0,
      right: over ? side.offsetWidth + 16 : 0,
      bottom: !side.hidden && !over && side.dataset.is === 'coach' ? h - side.offsetTop : bar,
    };
    stage.size(w, h, dense);
    if (stage.now) stage.draw(0);
    stripe();
  }
  /* one tick for every shot, in the colour of its kind */
  function stripe() {
    if (!shots) return;
    const w = ticks.clientWidth,
      h = ticks.clientHeight,
      k = Math.min(devicePixelRatio || 1, 2);
    ticks.width = w * k;
    ticks.height = h * k;
    const c = ticks.getContext('2d');
    c.scale(k, k);
    const wide = Math.max(1, Math.min(4, (w - 16) / shots.length - 1));
    for (const x of shots) {
      const g = groupOf(x.kind),
        tall = 5 + Math.min(1, Math.max(0, (x.kmh - 45) / 120)) * (h - 7);
      c.globalAlpha = state.only && g !== state.only ? 0.16 : 1;
      c.fillStyle = GROUPS[g][2];
      c.fillRect(8 + ((w - 16) * (x.n - 1)) / Math.max(1, shots.length - 1) - wide / 2, h - tall, wide, tall);
    }
  }

  /* ---- the panel on the side ---- */
  function panel(is) {
    side.dataset.is = is || '';
    side.hidden = !is;
    for (const k of ['list', 'tune', 'coach']) key(k).setAttribute('aria-expanded', k === is);
    rp.classList.toggle('open', !!is);
    if (is === 'list') {
      const by = g => shots.filter(x => groupOf(x.kind) === g).length;
      side.innerHTML = `<div class="rp-chips" role="group" aria-label="Which shots"><button type="button" data-only="" aria-pressed="${!state.only}">All ${int(shots.length)}</button>${Object.entries(
        GROUPS,
      )
        .filter(([g]) => by(g))
        .map(
          ([g, [n, , c]]) =>
            `<button type="button" data-only="${g}" aria-pressed="${state.only === g}" style="--c:${c}"><i></i>${n} ${int(by(g))}</button>`,
        )
        .join('')}</div><ol tabindex="-1">${queue()
        .map(
          x =>
            `<li><button type="button" data-n="${x.n}" style="--c:${GROUPS[groupOf(x.kind)][2]}"><i></i><span class="n">${x.n}</span><span class="k">${x.kind === 'serve' && x.second ? 'Second serve' : NAMES[x.kind]}</span><span class="v">${x.kmh} km/h</span></button></li>`,
        )
        .join('')}</ol><p class="rp-src">${esc(s.src)}</p>`;
    } else if (is === 'tune') {
      const row = (k, n) =>
        `<tr><th scope="row">${n}</th><td><input inputmode="decimal" data-mix="${k}" value="${choice.mix[k]}" aria-label="${n}, share in percent"></td><td><input inputmode="numeric" data-kmh="${k}" value="${choice.kmh[k]}" aria-label="${n}, speed in km/h"></td></tr>`;
      side.innerHTML = `<form class="rp-form"><h2>Your game</h2><p>SwingVision’s free app gives the total for a session, not each shot. Set how your shots usually divide up and how fast they are, and every session follows it.</p>
        <div class="rp-row"><fieldset><legend>Racket hand</legend><div class="rp-seg">${['right', 'left'].map(h => `<button type="button" data-hand="${h}" aria-pressed="${choice.hand === h}">${h === 'right' ? 'Right' : 'Left'}</button>`).join('')}</div></fieldset>
        <label class="rp-tall">Height, cm<input inputmode="numeric" data-tall value="${Math.round(choice.height || s.height || 183)}"></label></div>
        <fieldset><legend>Game</legend><div class="rp-seg">${[
          [true, 'Doubles'],
          [false, 'Singles'],
        ]
          .map(
            ([v, n]) => `<button type="button" data-doubles="${v}" aria-pressed="${(choice.doubles ?? !!s.doubles) === v}">${n}</button>`,
          )
          .join('')}</div></fieldset>
        <fieldset><legend>Shirt</legend><div class="rp-seg">${Object.entries(KIT)
          .map(([k, x]) => `<button type="button" data-kit="${k}" aria-pressed="${choice.kit === k}">${x.name}</button>`)
          .join('')}</div></fieldset>
        <table><thead><tr><th scope="col">Shot</th><th scope="col">Share, %</th><th scope="col">Speed, km/h</th></tr></thead><tbody>${Object.entries(
          NAMES,
        )
          .map(([k, n]) => row(k, n))
          .join('')}</tbody></table>
        <fieldset><legend>Court</legend><div class="rp-seg stack">${Object.entries(GROUND)
          .map(([k, g]) => `<button type="button" data-ground="${k}" aria-pressed="${choice.ground === k}">${g.name}</button>`)
          .join('')}</div></fieldset>
        <button type="button" class="rp-text" data-k="usual">Back to the usual numbers</button></form>`;
    }
    if (is === 'list') label();
    coach();
    size();
    wake();
  }
  let later;
  const changed = () => {
    clearTimeout(later);
    later = setTimeout(() => {
      o.save?.({
        hand: choice.hand,
        height: choice.height,
        kit: choice.kit,
        ground: choice.ground,
        doubles: choice.doubles,
        mix: { ...choice.mix },
        kmh: { ...choice.kmh },
      });
      const n = state.n;
      take(s.id, n);
    }, 500);
  };

  /* ---- buttons, keys and dragging ---- */
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b || !box.contains(b)) return;
    const d = b.dataset;
    if (d.k === 'close') box.close();
    else if (!shots || state.busy) return;
    else if (d.k === 'play') playing(!state.playing);
    else if (d.k === 'back') step(-1);
    else if (d.k === 'on') step(1);
    else if (d.k === 'again') {
      state.again = !state.again;
      b.setAttribute('aria-pressed', state.again);
      if (state.again) show(state.n, { play: true });
    } else if (d.k === 'sound') {
      sound ||= new Sound();
      sound.on = !sound.on;
      sound.wake();
      b.setAttribute('aria-pressed', sound.on);
      b.innerHTML = ic(sound.on ? 'sound' : 'mute');
    } else if (d.k === 'list' || d.k === 'tune' || d.k === 'coach') panel(side.dataset.is === d.k && !side.hidden ? null : d.k);
    else if (d.k === 'older' || d.k === 'newer') {
      const x = sessions[sessions.findIndex(x => x.id === s.id) + (d.k === 'older' ? -1 : 1)];
      if (x) take(x.id);
    } else if (d.k === 'usual') {
      Object.assign(choice.mix, USUAL.mix);
      Object.assign(choice.kmh, USUAL.kmh);
      changed();
      panel('tune');
    } else if (d.rate) {
      state.rate = +d.rate;
      for (const x of box.querySelectorAll('[data-rate]')) x.setAttribute('aria-pressed', x === b);
    } else if (d.take) take(d.take, +d.n || 1);
    else if (d.view) look(d.view);
    else if (d.n) show(+d.n, { play: true });
    else if ('only' in d) {
      state.only = d.only || null;
      stripe();
      panel('list');
      const q = queue();
      if (state.only && !q.some(x => x.n === state.n)) show((q.find(x => x.n > state.n) || q[0]).n, { play: state.playing });
    } else if (d.hand || d.ground || d.kit || d.doubles) {
      if (d.hand) choice.hand = d.hand;
      else if (d.doubles) choice.doubles = d.doubles === 'true';
      else if (d.kit) choice.kit = d.kit;
      else choice.ground = d.ground;
      for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b);
      changed();
    }
  };
  function look(v) {
    state.view = v;
    if (stage) {
      stage.view = v;
      stage.turn = { yaw: 0, pitch: 0, near: 1 };
    }
    for (const x of box.querySelectorAll('[data-view]')) x.setAttribute('aria-pressed', x.dataset.view === v);
    wake();
  }
  box.oninput = e => {
    const t = e.target;
    if (t === range && !state.busy) {
      let n = +t.value;
      if (state.only) n = queue().reduce((a, x) => (Math.abs(x.n - n) < Math.abs(a - n) ? x.n : a), queue()[0].n);
      show(n);
    } else if ('tall' in t.dataset) {
      const v = Math.round(parseFloat(t.value.replace(',', '.'))),
        ok = v >= 130 && v <= 220;
      t.toggleAttribute('aria-invalid', !ok);
      if (!ok) return;
      choice.height = v;
      changed();
    } else if (t.dataset.mix || t.dataset.kmh) {
      const v = parseFloat(t.value.replace(',', '.')),
        k = t.dataset.mix || t.dataset.kmh,
        ok = t.dataset.mix ? v >= 0 && v <= 100 : v >= 30 && v <= 230;
      t.toggleAttribute('aria-invalid', !ok);
      if (!ok) return;
      (t.dataset.mix ? choice.mix : choice.kmh)[k] = v;
      if (Object.values(choice.mix).some(x => x > 0)) changed();
    }
  };
  box.onchange = e => {
    if (e.target === pick) take(pick.value);
  };
  box.onsubmit = e => e.preventDefault();
  box.onkeydown = e => {
    if (e.target.matches('input:not([type=range]), select') || e.metaKey || e.ctrlKey || e.altKey) return;
    const views = Object.keys(VIEWS);
    if (e.key === ' ' && !e.target.closest('button')) playing(!state.playing);
    else if (e.key === 'ArrowRight' && e.target !== range) step(1);
    else if (e.key === 'ArrowLeft' && e.target !== range) step(-1);
    else if (views[+e.key - 1]) look(views[+e.key - 1]);
    else return;
    e.preventDefault();
  };
  const fingers = new Map();
  let apart = 0;
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    state.moved = 0;
    apart = 0;
  };
  canvas.onpointermove = e => {
    const was = fingers.get(e.pointerId);
    if (!was || !stage?.now) return;
    const dx = e.clientX - was[0],
      dy = e.clientY - was[1];
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    state.moved += Math.abs(dx) + Math.abs(dy);
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()],
        far = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (apart) stage.turn.near = Math.min(2.2, Math.max(0.35, (stage.turn.near * apart) / far));
      apart = far;
    } else {
      stage.turn.yaw -= dx * 0.0055;
      stage.turn.pitch = Math.min(1.3, Math.max(-0.7, stage.turn.pitch + dy * 0.004));
    }
    wake();
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    fingers.delete(e.pointerId);
    apart = 0;
    if (e.type === 'pointerup' && state.moved < 6 && !fingers.size && shots && !state.busy) {
      if (small && !side.hidden) panel(null);
      else playing(!state.playing);
    }
  };
  canvas.ondblclick = () => look(state.view);
  canvas.addEventListener(
    'wheel',
    e => {
      if (!stage?.now) return;
      e.preventDefault();
      stage.turn.near = Math.min(2.2, Math.max(0.35, stage.turn.near * Math.exp(e.deltaY * 0.001)));
      wake();
    },
    { passive: false },
  );
  const watch = new ResizeObserver(() => {
    size();
    wake();
  });
  watch.observe(rp);
  const close = () => {
    if (state.closed) return;
    state.closed = true;
    watch.disconnect();
    clearTimeout(later);
    sound?.stop();
    stage?.dispose();
    box.onclick = box.oninput = box.onchange = box.onkeydown = box.onsubmit = null;
    box.innerHTML = '';
  };
  box.addEventListener('close', close, { once: true });

  const fail = e => {
    console.error(e);
    fade.classList.add('on');
    fade.innerHTML = `<p>${/webgl|context/i.test(e?.message || '') ? 'This browser can’t draw 3D here. Try Safari or Chrome, with hardware acceleration switched on.' : 'The court didn’t load. Check your connection, close this and try again.'}</p>`;
  };
  take(o.id, o.shot || 1)
    .then(() => {
      if (o.panel && !state.closed) panel(o.panel);
      if (!state.closed && !o.still) playing(true);
      key('play').focus({ preventScroll: true });
    })
    .catch(fail);
  window.Replay.at = {
    state,
    show,
    look,
    playing,
    panel,
    take: (id, n) => take(id, n).catch(fail),
    stage: () => stage,
    shots: () => shots,
    seek: (r, t) => ((state.rally = r), (state.t = t), draw(0)),
  };
}
/* at: the open replay's own controls, for tests */
window.Replay = { open, at: null };
