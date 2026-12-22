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
const sumOf = s =>
  [s.shots ? `${int(s.shots)} shots in ${hm(s.min)}` : hm(s.min), s.km && dist(s.km), s.hr && `${s.hr} bpm`].filter(Boolean).join(', ');
/* what the player needs to know about one session */
function toReplay(D, s) {
  const c = curveOf(D, s),
    size = S.data.height,
    rate = s.shots ? 0 : usualRate(D),
    follows = mine() ? 'follow “Your game”' : 'are typical for a club player';
  return {
    id: s.id,
    seed: `${s.d}T${s.at}`, // stays the same when a newer export numbers its sessions afresh
    shots: s.shots || Math.max(1, Math.round((rate * s.min) / 60)),
    about: !s.shots,
    min: s.min,
    height: !S.sample && size > 120 && size < 220 ? size / 100 : null,
    hour: s.at / 60,
    month: +s.d.slice(5, 7) - 1,
    sum: sumOf(s),
    src: `Drawn from this session’s totals: ${sumOf(s)}. ${s.shots ? (s.est ? 'The' : 'SwingVision’s free app doesn’t share each shot, so their') : `It has no shot count, so it has the usual ${rate} shots an hour. Their`} order, type and speed ${s.est ? 'of the shots ' : ''}${follows}.`,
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
async function relive(id) {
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
  if (b) relive(b.dataset.play);
});
