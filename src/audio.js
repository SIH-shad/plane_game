// All sound is made on the spot. There are no audio files.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      const a = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = a.createGain(); this.out.gain.value = this.on ? 0.5 : 0; const lim = a.createDynamicsCompressor(); this.out.connect(lim).connect(a.destination);
      const n = this.noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.86 + (Math.random() * 2 - 1) * 0.35; d[i] = b; }
      const src = a.createBufferSource(); src.buffer = n; src.loop = true; this.lp = a.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.8; this.roar = a.createGain(); this.roar.gain.value = 0; src.connect(this.lp).connect(this.roar).connect(this.out); src.start();
      const o = this.whine = a.createOscillator(); o.type = 'triangle'; this.whineG = a.createGain(); this.whineG.gain.value = 0; o.connect(this.whineG).connect(this.out); o.start();
    } catch { this.ctx = null; }
  }
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05); }
  engine(f, alive) { if (!this.ctx) return; const t = this.ctx.currentTime, p = f.speed / 390, s = (n, v) => n.setTargetAtTime(v, t, 0.08); s(this.lp.frequency, 260 + p * 700 + f.boost * 900); s(this.roar.gain, alive ? 0.16 + f.throttle * 0.1 + f.boost * 0.32 : 0); s(this.whine.frequency, 210 + p * 380 + f.boost * 90); s(this.whineG.gain, alive ? 0.012 : 0); }
  hush() { if (this.ctx) { const t = this.ctx.currentTime; this.roar.gain.setTargetAtTime(0, t, 0.08); this.whineG.gain.setTargetAtTime(0, t, 0.08); } }
  #burst(vol, len, f0, f1) { const a = this.ctx; if (!a || vol < 0.005) return; const t = a.currentTime, s = a.createBufferSource(), g = a.createGain(), l = a.createBiquadFilter(); s.buffer = this.noise; l.type = 'lowpass'; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(l).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len); }
  #beep(f, len, vol = 0.07, at = 0) { const a = this.ctx; if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len * 0.7, 0.02); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.1); }
  events(list, me) {
    if (!this.ctx) return;
    for (const e of list) { const at = e.pos || e.pilot?.flight.pos, near = at ? Math.max(0, 1 - at.distanceTo(me.flight.pos) / 2200) : 1;
      if (e.type === 'gun') this.#burst(e.pilot === me ? 0.38 : 0.16 * near, 0.09, 3200, 500); else if (e.type === 'missile') this.#burst(0.7, 1.1, 4200, 260); else if (e.type === 'kill' || e.type === 'boom') { this.#burst(1.3 * near + 0.1, 1.8, 1800, 60); if (e.by === me) { this.#beep(660, 0.08); this.#beep(990, 0.14, 0.07, 0.1); } } else if (e.type === 'locked') { this.#beep(1300, 0.07); this.#beep(1300, 0.07, 0.07, 0.12); } else if (e.type === 'hit') this.#burst(e.pilot === me ? 0.55 : 0.2, 0.12, 5200, 900); }
  }
}
