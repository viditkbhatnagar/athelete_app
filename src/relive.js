/* ===== watch a session again =====
   Every tennis session can be replayed on a 3D court. The court, the players and the maths live in replay/, and are only fetched when
   someone opens a session. */
const canPlay = s => !!s && s.g === 'tennis' && s.min >= 5;
/* shots an hour over all sessions that have a count: what a session without one is replayed with */
const usualRate = D => {
  const hit = onCourt(D).filter(s => s.shots);
  return hit.length ? Math.round((sum(hit.map(s => s.shots)) / time(hit)) * 60) : 200;
};
function playButton(D, s, text = '') {
  const b = h('button', text ? 'btn q s go' : 'go', ic('play') + (text ? `<span>${esc(text)}</span>` : ''));
  b.type = 'button';
  b.dataset.play = s.id;
  if (!text) b.setAttribute('aria-label', `Replay ${dFull(D.s0 + s.i)}, ${s.shots ? int(s.shots) + ' shots' : hm(s.min)}`);
  return b;
}
/* the card on the Tennis screen */
function replayCard(D, s, count) {
  const b = h(
    'button',
    'still',
    `<img src="replay/poster.jpg" alt="" loading="lazy" width="1200" height="600"><span class="btn s">${ic('play')}Play ${esc(dDay(D.s0 + s.i))}</span>`,
  );
  b.type = 'button';
  b.dataset.play = s.id;
  return card({
    span: 2,
    title: 'Watch it again',
    m: 'tennis',
    tag: s.shots ? `${int(s.shots)} shots` : hm(s.min),
    sub: `Your shots on a 3D court, one after another. ${count > 1 ? `Any of ${int(count)} sessions: tap its play button, or choose it in the player` : ''}`,
    body: b,
    src: 'Drawn from the totals of each session',
  });
}
/* where the filmed shots came down and where the better ones would: the other half of the court from above, the net on the left */
function spotMap() {
  const FROM = -1.2,
    FAR = 13.4,
    WIDE = 9.3,
    SIDE = 4.115,
    SERVE = 6.4,
    BASE = 11.885;
  return plot(226, 'Where your filmed shots landed, and where the better choice lands', (W, H) => {
    const k = Math.min(W / (FAR - FROM), (H - 18) / WIDE),
      left = (W - k * (FAR - FROM)) / 2,
      X = z => left + (z - FROM) * k,
      Y = x => (H - 18) / 2 + x * k,
      line = (z1, x1, z2, x2, c = '') =>
        `<line class="ct ${c}" x1="${X(z1).toFixed(1)}" x2="${X(z2).toFixed(1)}" y1="${Y(x1).toFixed(1)}" y2="${Y(x2).toFixed(1)}"/>`,
      name = (z, t) => `<text class="ax" x="${X(z).toFixed(1)}" y="${H - 3}" text-anchor="middle">${t}</text>`,
      P = COACH.spots.map(([n, x, z, bx, bz, fine]) => ({ n, fine, z, bz, a: [X(z), Y(x)], b: [X(bz), Y(bx)] }));
    return {
      n: P.length,
      base: H - 18,
      svg:
        line(0, -SIDE, BASE, -SIDE) +
        line(0, SIDE, BASE, SIDE) +
        line(BASE, -SIDE, BASE, SIDE) +
        line(SERVE, -SIDE, SERVE, SIDE) +
        line(0, 0, SERVE, 0) +
        line(0, -SIDE - 0.4, 0, SIDE + 0.4, 'net') +
        name(0, 'Net') +
        name(SERVE, 'Service line') +
        name(BASE, 'Baseline') +
        COACH.aims
          .map(
            ([x, z, sx, sz]) =>
              `<ellipse class="bt" cx="${X(z).toFixed(1)}" cy="${Y(x).toFixed(1)}" rx="${(sz * k).toFixed(1)}" ry="${(sx * k).toFixed(1)}"/>`,
          )
          .join('') +
        P.map(p => `<circle class="yr" cx="${p.a[0].toFixed(1)}" cy="${p.a[1].toFixed(1)}" r="4"/>`).join('') +
        COACH.aims
          .map(([x, z, , , n]) => `<text class="bn" x="${X(z).toFixed(1)}" y="${(Y(x) + 4.5).toFixed(1)}" text-anchor="middle">${n}</text>`)
          .join(''),
      near: (x, y) => P.reduce((b, p, i) => (Math.hypot(p.a[0] - x, p.a[1] - y) < Math.hypot(P[b].a[0] - x, P[b].a[1] - y) ? i : b), 0),
      at: i => {
        const p = P[i];
        return {
          x: null,
          dots: [
            [...p.a, 'var(--data)'],
            [...p.b, 'var(--good)'],
          ],
          title: `Shot ${p.n}`,
          rows: [
            p.z < 0.2 ? ['In the net', 'yours'] : [`${p.z.toFixed(1)} m`, 'past the net, yours'],
            [`${p.bz.toFixed(1)} m`, p.fine ? 'past the net, the next best' : 'past the net, the better one'],
          ],
        };
      },
    };
  });
}
/* the shot coach: what a model makes of the shots in his video */
function coachCard() {
  if (!COACH || S.sample) return null;
  const v = COACH,
    both = h('div', 'do'),
    b = (text, panel) => {
      const x = h('button', 'btn q s go', ic('play') + `<span>${text}</span>`);
      x.type = 'button';
      x.dataset.play = 'film';
      if (panel) x.dataset.panel = panel;
      return x;
    };
  both.append(b('Shot by shot', 'coach'), b('Watch the rallies'));
  return card({
    span: 2,
    title: 'Shot coach',
    m: 'tennis',
    big: num((v.fine / v.judged) * 100, 'int', '% well chosen'),
    sub: `Yours land ${v.deep[0].toFixed(1)} m past the net on average, the better ones ${v.deep[1].toFixed(1)} m. ${v.early.n} of ${v.early.of} balls could be met earlier`,
    tag: `${v.shots} filmed shots`,
    body: [
      spotMap(),
      '<div class="key"><span><i class="sq" style="background:var(--data)"></i>Yours</span><span><i class="sq" style="background:var(--good)"></i>Better choice, and for how many of them</span></div>',
      both,
    ],
    src: 'A model’s advice from the rallies in your video, one against one',
    table: () => [
      ['Ball met', 'Shots', 'Yours goes in', 'Better one', 'Yours lands', 'Better one'],
      v.bands.map(x => [x.name, x.n, ...x.in.map(p => `${Math.round(p * 100)}%`), ...x.deep.map(m => `${m.toFixed(1)} m`)]),
    ],
  });
}
const sumOf = s =>
  [s.shots ? `${int(s.shots)} shots in ${hm(s.min)}` : hm(s.min), s.km && dist(s.km), s.hr && `${s.hr} bpm`].filter(Boolean).join(', ');
/* what the player needs to know about one session */
function toReplay(D, s) {
  const c = curveOf(D, s),
    size = S.data.height,
    rate = s.shots ? 0 : usualRate(D),
    follows = mine() ? 'follow “Your game”' : 'are those of a club player, with the speeds of the filmed forehands and backhands';
  return {
    id: s.id,
    seed: `${s.d}T${s.at}`, // stays the same when a newer export numbers its sessions afresh
    shots: s.shots || Math.max(1, Math.round((rate * s.min) / 60)),
    about: !s.shots,
    min: s.min,
    height: !S.sample && size > 120 && size < 220 ? size : null,
    doubles: !S.sample,
    hour: s.at / 60,
    month: +s.d.slice(5, 7) - 1,
    sum: sumOf(s),
    src: `Drawn from this session’s totals: ${sumOf(s)}. ${S.sample ? '' : 'It is drawn as doubles, and the other three players are invented. '}${s.shots ? (s.est ? 'The' : 'SwingVision’s free app doesn’t share each shot, so their') : `It has no shot count, so it has the usual ${rate} shots an hour. Their`} order, type and speed ${s.est ? 'of the shots ' : ''}${follows}.`,
    beat: c?.hr ? t => c.hr[Math.min(c.hr.length - 1, Math.round(t / c.step))] || null : null,
  };
}
let replaying = null;
const fetchReplay = async () => {
  if (window.Replay) return;
  const r = await fetch('replay/replay.js');
  if (!r.ok) throw new Error('replay.js ' + r.status);
  const s = h('script');
  s.textContent = await r.text();
  document.head.append(s);
  if (!window.Replay) throw new Error('replay.js did not start');
};
async function relive(id, panel) {
  const box = $('#replay'),
    d = D();
  if (box.open) return;
  hideTip();
  box.innerHTML = '<p class="wait">Setting up the court…</p>';
  box.showModal();
  try {
    await (replaying ||= fetchReplay());
  } catch (e) {
    console.error(e);
    replaying = null;
    box.innerHTML =
      '<p class="wait">The court didn’t load. Check your connection and try again.<button type="button" class="btn s">Close</button></p>';
    $('button', box).onclick = () => box.close();
    return;
  }
  if (!box.open) return;
  const list = onCourt(d).filter(canPlay);
  window.Replay.open(box, {
    id,
    panel,
    coach: COACH,
    base: 'replay/',
    still: matchMedia('(prefers-reduced-motion: reduce)').matches,
    sessions: list.map(s => ({ id: s.id, year: s.d.slice(0, 4), label: `${dDay(d.s0 + s.i)} ${s.d.slice(0, 4)}, ${clock(s.at)}` })),
    full: async x => toReplay(d, d.byId.get(x)),
    set: S.set.game,
    save: mine()
      ? game => {
          S.set.game = game;
          keep();
        }
      : null,
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-play]');
  if (b) relive(b.dataset.play, b.dataset.panel);
});
