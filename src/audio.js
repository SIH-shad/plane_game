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
      const s2 = a.createBufferSource(); s2.buffer = n; s2.loop = true; s2.playbackRate.value = 0.42; this.deep = a.createBiquadFilter(); this.deep.type = 'lowpass'; this.deep.frequency.value = 120; this.boom = a.createGain(); this.boom.gain.value = 0; s2.connect(this.deep).connect(this.boom).connect(this.out); s2.start();
    } catch { this.ctx = null; }
  }
  mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05); }
  // One engine voice that changes character with what you are riding
  engine(game, dt) {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = (n, v) => n.setTargetAtTime(v, t, 0.08), r = game.ride, on = game.player.alive, sp = Math.abs(r?.speed || 0); let cut = 500, roar = 0, hum = 60, vol = 0, type = 'triangle';
    if (on && r?.kind === 'jet') { const f = r.flight, p = f.speed / 390, run = f.dead ? 0 : 1; cut = 260 + p * 700 + f.boost * 900; roar = (0.10 + f.throttle * 0.13 + f.boost * 0.32) * run + p * 0.06; hum = 210 + p * 380 + f.boost * 90; vol = 0.012 * run; }
    else if (on && r?.kind === 'bomber') { const f = r.flight, g = f.dead ? 0 : f.throttle; cut = 170 + f.speed * 1.4 + f.boost * 260; roar = 0.13 + g * 0.16 + f.boost * 0.16; hum = 74 + f.speed * 0.35; vol = f.dead ? 0 : 0.02; }
    else if (on && r?.kind === 'heli') { const f = r.flight, g = f.dead ? 0 : f.throttle; type = 'sawtooth'; hum = 19 + g * 9; vol = f.landed && g < 0.05 ? 0 : 0.10 + g * 0.09; cut = 420 + g * 500 + f.speed * 3; roar = g * 0.13 + f.speed * 0.0009; }
    else if (on && r?.kind === 'mini') { const f = r.flight, g = f.dead ? 0 : 0.35 + f.throttle * 0.5 + f.boost * 0.4; type = 'sawtooth'; hum = 48 + g * 62 + f.speed * 0.25; vol = g * 0.075; cut = 500 + f.speed * 6; roar = 0.05 + f.speed * 0.0012; }
    else if (on && r) { const ship = r.kind === 'ship', dead = r.fuel <= 0 || r.flooded, top = r.spec.land ? r.spec.road : r.spec.top, x = sp / top, gear = r.spec.land ? x * 4 % 1 * 0.5 + x * 0.6 : x; type = 'sawtooth'; hum = ship ? 30 + x * 14 : (r.kind === 'boat' ? 52 : 44) + gear * 95 + Math.max(0, r.gas) * 14; vol = dead ? 0 : ship ? 0.10 : 0.045 + Math.max(0, r.gas) * 0.03; cut = r.spec.sea ? 700 + x * 900 : 380 + x * 900; roar = r.spec.sea ? x * 0.22 : x * 0.10 + (r.slide > 3 && r.onRoad ? 0.10 : 0); }
    else if (on && game.person.state === 'chute') { cut = 900; roar = 0.10; } else if (on) { cut = 420; roar = 0.022; }
    if (this.whine.type !== type) this.whine.type = type; s(this.lp.frequency, cut); s(this.roar.gain, roar); s(this.whine.frequency, hum); s(this.whineG.gain, vol);
    if (on && !r) { const p = game.person; if (p.state === 'walk' || p.state === 'run') { const n = Math.floor(p.stride / Math.PI); if (n !== this.foot) { this.foot = n; this.#burst(p.state === 'run' ? 0.16 : 0.09, 0.07, 1500, 260); } } else if (p.state === 'swim' && p.speed > 1) { const n = Math.floor(p.stride / 2.6); if (n !== this.foot) { this.foot = n; this.#burst(0.10, 0.3, 1900, 500); } } }
  }
  // A rocket leaving: a deep roar, 0 to 1
  rocket(loud) { if (!this.ctx) return; const t = this.ctx.currentTime; if (loud < 0.004 && !this.rumbling) return; this.rumbling = loud >= 0.004; this.boom.gain.setTargetAtTime(loud * 1.5, t, 0.25); this.deep.frequency.setTargetAtTime(90 + loud * 620, t, 0.3); }
  hush() { if (this.ctx) { const t = this.ctx.currentTime; this.roar.gain.setTargetAtTime(0, t, 0.08); this.whineG.gain.setTargetAtTime(0, t, 0.08); } }
  #burst(vol, len, f0, f1) { const a = this.ctx; if (!a || vol < 0.005) return; const t = a.currentTime, s = a.createBufferSource(), g = a.createGain(), l = a.createBiquadFilter(); s.buffer = this.noise; l.type = 'lowpass'; l.frequency.setValueAtTime(f0, t); l.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(l).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len); }
  #beep(f, len, vol = 0.07, at = 0) { const a = this.ctx; if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len * 0.7, 0.02); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.1); }
  tick(go) { this.#beep(go ? 988 : 494, go ? 0.35 : 0.14, 0.08); }
  events(list, me) {
    if (!this.ctx) return;
    for (const e of list) { if (e.type === 'launch') { this.#burst(0.9, 3.2, 1500, 120); continue; } if (e.type === 'bomb') { this.#burst(e.pilot === me ? 0.3 : 0.05, 0.25, 900, 160); continue; } if (e.type === 'impact') { this.#burst((e.bomb ? 1.1 : 1.5) * Math.max(0.12, 1 - e.pos.distanceTo(me.flight.pos) / 9000), 2.8, 1300, 45); continue; } if (e.type === 'lift') { this.#burst(0.3, 0.9, 500, 120); continue; } if (e.type === 'pick') { this.#beep(330, 0.06); continue; } if (e.type === 'fit') { this.#burst(0.5, 0.15, 2600, 300); if (e.done) { this.#beep(660, 0.1, 0.07, 0.2); this.#beep(880, 0.2, 0.07, 0.34); } continue; } if (e.type === 'rocket') { this.#burst(e.pilot === me ? 0.55 : 0.2, 0.7, 5200, 400); continue; } if (e.type === 'razed') { this.#beep(660, 0.08); this.#beep(990, 0.16, 0.07, 0.1); } const at = e.pos || e.pilot?.flight.pos, near = at ? Math.max(0, 1 - at.distanceTo(me.flight.pos) / 2200) : 1;
      if (e.type === 'gun') this.#burst(e.pilot === me ? 0.38 : 0.16 * near, 0.09, 3200, 500); else if (e.type === 'missile') this.#burst(0.7, 1.1, 4200, 260); else if (e.type === 'kill' || e.type === 'boom') { this.#burst(1.3 * near + 0.1, 1.8, 1800, 60); if (e.by === me) { this.#beep(660, 0.08); this.#beep(990, 0.14, 0.07, 0.1); } } else if (e.type === 'locked') { this.#beep(1300, 0.07); this.#beep(1300, 0.07, 0.07, 0.12); } else if (e.type === 'enter') this.#burst(0.22, 0.12, 700, 180); else if (e.type === 'touchdown') this.#burst(0.5, 0.35, e.wet ? 3000 : 5200, 700); else if (e.type === 'bump') this.#burst(0.4 + e.hard * 0.5, 0.25, 2200, 120); else if (e.type === 'full') { this.#beep(784, 0.07); this.#beep(1046, 0.12, 0.07, 0.09); } else if (e.type === 'lowfuel' || e.type === 'dry') { this.#beep(420, 0.12); this.#beep(330, 0.16, 0.07, 0.16); } else if (e.type === 'hit') this.#burst(e.pilot === me ? 0.55 : 0.2, 0.12, 5200, 900); }
  }
}
