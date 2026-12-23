// Mouse, keyboard, gamepad and touch, all turned into one simple stick.
export class Input {
  constructor(el, toPixels) {
    this.keys = new Set(); this.aim = { x: 0, y: 0 }; this.mode = 'keys'; this.btn = {}; this.held = {}; this.thumb = null;
    this.touch = matchMedia('(pointer: coarse)').matches; this.look = null; this.throttle = 0.6; this.on = {}; this.moved = 0;
    this.zones = () => []; const tap = (x, y) => this.zones().find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h);
    const game = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
    addEventListener('keydown', (e) => {
      if (game.has(e.code)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey) return; this.keys.add(e.code); this.on.key?.(e.code);
      if (/^(Key[WASD]|Arrow)/.test(e.code)) this.mode = 'keys';
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    const stop = () => { this.keys.clear(); this.btn = {}; this.held = {}; this.thumb = null; this.on.blur?.(); };
    addEventListener('blur', stop); document.addEventListener('visibilitychange', () => document.hidden && stop());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    const aim = (e) => { const r = el.getBoundingClientRect(), k = r.height * 0.42; let x = (e.clientX - r.left - r.width / 2) / k, y = -(e.clientY - r.top - r.height / 2) / k; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.aim.x = x; this.aim.y = y; };
    const pads = new Map();
    el.addEventListener('pointerdown', (e) => {
      el.focus?.({ preventScroll: true }); try { el.setPointerCapture(e.pointerId); } catch { /* fine without it */ }
      const p = toPixels(e), z = tap(p.x, p.y); this.touch = e.pointerType === 'touch';
      if (z && (this.on.zone?.(z.id) || this.touch)) { if (this.touch) { pads.set(e.pointerId, z.id); this.held[z.id] = true; } return; }
      if (this.touch) { if (!this.thumb && p.x < p.w * 0.55) { pads.set(e.pointerId, 'thumb'); this.thumb = { x0: p.x, y0: p.y, x: p.x, y: p.y }; } }
      else { this.btn[e.button] = true; this.mode = 'mouse'; aim(e); }
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') { if (pads.get(e.pointerId) === 'thumb' && this.thumb) { const p = toPixels(e), t = this.thumb; let dx = p.x - t.x0, dy = p.y - t.y0; const l = Math.hypot(dx, dy); if (l > 30) { dx *= 30 / l; dy *= 30 / l; } t.x = t.x0 + dx; t.y = t.y0 + dy; } return; }
      this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.mode === 'keys' && this.moved > 24) this.mode = 'mouse'; aim(e);
    });
    const up = (e) => { const z = pads.get(e.pointerId); if (z) { pads.delete(e.pointerId); if (z === 'thumb') this.thumb = null; else this.held[z] = false; } else this.btn[e.button] = false; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('wheel', (e) => { this.throttle = Math.min(1, Math.max(0, this.throttle - Math.sign(e.deltaY) * 0.08)); }, { passive: true });
  }

  // Fill in the pilot's input for this frame.
  read(out, dt, invert) {
    const k = this.keys, has = (...a) => a.some((c) => k.has(c)); let x = 0, y = 0, yaw = 0;
    // Gentle near the middle, strong at the edge: small moves stay precise.
    const curve = (v) => { const a = Math.abs(v); return a < 0.05 ? 0 : Math.sign(v) * Math.pow((a - 0.05) / 0.95, 1.5); };
    x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0); y = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0);
    if (x || y) this.moved = 0; else if (this.mode === 'mouse' && !this.touch) { x = curve(this.aim.x); y = curve(this.aim.y); }
    if (this.thumb) { x = curve((this.thumb.x - this.thumb.x0) / 30); y = curve(-(this.thumb.y - this.thumb.y0) / 30); }
    yaw = (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0);
    let boost = has('ShiftLeft', 'ShiftRight') || this.held.boost, brake = has('KeyX', 'KeyZ'), gun = has('Space') || this.btn[0] || this.held.gun, missile = has('KeyF', 'Enter') || this.btn[2] || this.held.missile;
    this.look = null;
    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    if (pad) {
      const dz = (v) => (Math.abs(v) < 0.12 ? 0 : v); const px = dz(pad.axes[0]), py = dz(pad.axes[1]); if (px || py) { x = curve(px); y = -curve(py); this.mode = 'pad'; }
      const b = (i) => pad.buttons[i]?.pressed; boost ||= b(7); brake ||= b(6); gun ||= b(0) || b(5); missile ||= b(1) || b(4); if (b(3) && !this.padC) this.on.key?.('KeyC'); this.padC = b(3); if (b(9) && !this.padP) this.on.key?.('KeyP'); this.padP = b(9);
      const lx = dz(pad.axes[2] || 0), ly = dz(pad.axes[3] || 0); if (lx || ly) this.look = { x: lx * 2, y: -ly };
    }
    if (has('KeyR')) this.throttle = Math.min(1, this.throttle + dt * 0.7); if (has('KeyG')) this.throttle = Math.max(0, this.throttle - dt * 0.7);
    if (has('KeyV')) this.look = { x: Math.PI, y: 0 };
    Object.assign(out, { x, y: invert ? -y : y, yaw, boost: !!boost, brake: !!brake, gun: !!gun, missile: !!missile, throttle: this.throttle });
  }
}
