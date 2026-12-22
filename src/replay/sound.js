// The sound of a rally, made here: strings on a ball, and the bounce. No recordings.
export class Sound {
  on = false;
  wake() {
    this.at ||= new (window.AudioContext || window.webkitAudioContext)();
    if (this.at.state === 'suspended') this.at.resume();
    if (!this.hiss) {
      const n = this.at.sampleRate * 0.2,
        b = (this.hiss = this.at.createBuffer(1, n, this.at.sampleRate)),
        d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
  }
  stop() {
    this.at?.close();
    this.at = null;
  }
  /* a knock: a short burst of noise in a narrow band over a falling tone */
  knock(loud, tone, band, long, wait = 0) {
    const a = this.at,
      t = a.currentTime + wait,
      out = a.createGain(),
      noise = a.createBufferSource(),
      filter = a.createBiquadFilter(),
      thump = a.createOscillator(),
      low = a.createGain();
    out.gain.setValueAtTime(loud, t);
    out.gain.exponentialRampToValueAtTime(0.0008, t + long);
    noise.buffer = this.hiss;
    filter.type = 'bandpass';
    filter.frequency.value = band;
    filter.Q.value = 1.1;
    thump.frequency.setValueAtTime(tone, t);
    thump.frequency.exponentialRampToValueAtTime(tone * 0.55, t + long);
    low.gain.value = 0.55;
    noise.connect(filter).connect(out);
    thump.connect(low).connect(out);
    out.connect(a.destination);
    noise.start(t);
    thump.start(t);
    noise.stop(t + long);
    thump.stop(t + long);
  }
  /* everything that happens between two moments of a rally */
  between(plan, from, to, rate) {
    if (!this.at || to - from > 0.5) return;
    for (const h of plan.hits) {
      const near = h.who === 'me' ? 1 : 0.42,
        hard = Math.min(1, h.kmh / 130);
      if (h.t >= from && h.t < to) this.knock(0.5 * near * (0.45 + 0.55 * hard), 330, 1500 + 500 * hard, 0.085, (h.t - from) / rate);
      for (const b of h.flight.hits.slice(0, 2)) {
        const t = h.t + b.t,
          after = plan.hits.find(x => x.t > h.t);
        if (t >= from && t < to && (!after || t < after.t))
          this.knock(0.16 * (h.who === 'opp' ? 1 : 0.4), 150, 700, 0.06, (t - from) / rate);
      }
    }
  }
}
