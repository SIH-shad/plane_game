// Mouse, keyboard, gamepad and touch, all turned into simple sticks and buttons.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export class Input {
  constructor(el, toPixels) {
    this.keys = new Set(); this.aim = { x: 0, y: 0 }; this.mode = 'keys'; this.btn = {}; this.held = {}; this.thumb = null; this.eye = { yaw: 0, pitch: -0.14, idle: 9 };
    this.touch = matchMedia('(pointer: coarse)').matches; this.look = null; this.throttle = 0.6; this.on = {}; this.moved = 0; this.edge = { x: 0, y: 0 }; this.menu = false; this.map = false; this.locked = false;
    this.zones = () => []; const tap = (x, y) => this.zones().find((z) => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h);
    const game = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Enter']);
    const typing = (e) => /^(INPUT|TEXTAREA|BUTTON)$/.test(e.target?.tagName);
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (game.has(e.code)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey) return; this.keys.add(e.code); this.on.key?.(e.code);
      if (/^(Key[WASD]|Arrow)/.test(e.code)) this.mode = 'keys';
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    const stop = () => { this.keys.clear(); this.btn = {}; this.held = {}; this.thumb = null; this.edge = { x: 0, y: 0 }; this.on.blur?.(); };
    addEventListener('blur', stop); document.addEventListener('visibilitychange', () => document.hidden && stop());
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (this.locked && this.menu) { this.free(); return; } /* a menu opened in the meantime */ if (was && !this.locked && !this.letGo) this.on.blur?.(); this.letGo = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.lock = () => { if (this.touch || this.locked) return; try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* the mouse still works without it */ } };
    this.free = () => { if (this.locked) { this.letGo = true; document.exitPointerLock?.(); } };
    const aim = (e) => { if (this.locked) return; const r = el.getBoundingClientRect(), k = r.height * 0.42; let x = (e.clientX - r.left - r.width / 2) / k, y = -(e.clientY - r.top - r.height / 2) / k; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.aim.x = x; this.aim.y = y; const ex = (e.clientX - r.left) / r.width * 2 - 1, q = (v) => (Math.abs(v) > 0.82 ? Math.sign(v) * (Math.abs(v) - 0.82) / 0.18 : 0); this.edge.x = q(clamp(ex, -1, 1)); };
    const turn = (dx, dy, k) => { this.eye.yaw += dx * k; this.eye.pitch = clamp(this.eye.pitch - dy * k, -1.35, 1.1); if (Math.abs(dx) + Math.abs(dy) > 0.5) this.eye.idle = 0; };
    const pads = new Map(); let grab = null;
    el.addEventListener('pointerdown', (e) => {
      el.focus?.({ preventScroll: true }); if (!this.locked) try { el.setPointerCapture(e.pointerId); } catch { /* fine without it */ }
      const p = toPixels(e), z = this.locked ? null : tap(p.x, p.y); this.touch = e.pointerType === 'touch';
      if (z && (this.on.zone?.(z.id) || this.touch)) { if (this.touch && !this.menu) { pads.set(e.pointerId, z.id); this.held[z.id] = true; } return; }
      if (this.map) { grab = { id: e.pointerId, ...p, far: 0 }; return; } if (this.menu) return;
      if (this.touch) { if (!this.thumb && p.x < p.w * 0.5) { pads.set(e.pointerId, 'thumb'); this.thumb = { x0: p.x, y0: p.y, x: p.x, y: p.y }; } else pads.set(e.pointerId, { look: true, x: e.clientX, y: e.clientY, p, far: 0 }); }
      else { this.btn[e.button] = true; if (!this.still) this.mode = 'mouse'; aim(e); this.lock(); this.on.click?.(e.button); }
    });
    addEventListener('pointermove', (e) => {
      if (grab && grab.id === e.pointerId) { const p = toPixels(e); this.on.drag?.(p.x - grab.x, p.y - grab.y); grab.far += Math.abs(p.x - grab.x) + Math.abs(p.y - grab.y); grab.x = p.x; grab.y = p.y; return; }
      if (e.pointerType === 'touch') { const q = pads.get(e.pointerId); if (q === 'thumb' && this.thumb) { const p = toPixels(e), t = this.thumb; let dx = p.x - t.x0, dy = p.y - t.y0; const l = Math.hypot(dx, dy); if (l > 30) { dx *= 30 / l; dy *= 30 / l; } t.x = t.x0 + dx; t.y = t.y0 + dy; } else if (q?.look) { q.far += Math.abs(e.clientX - q.x) + Math.abs(e.clientY - q.y); turn(e.clientX - q.x, e.clientY - q.y, 0.0075); q.x = e.clientX; q.y = e.clientY; } return; }
      if (this.menu) return; this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.mode === 'keys' && this.moved > 24 && !this.still) this.mode = 'mouse'; turn(e.movementX, e.movementY, 0.0028);
      if (this.locked) { const a = this.aim, k = el.getBoundingClientRect().height * 0.42; a.x += e.movementX / k; a.y -= e.movementY / k; const l = Math.hypot(a.x, a.y); if (l > 1) { a.x /= l; a.y /= l; } } else aim(e);
    });
    const up = (e) => { if (grab && grab.id === e.pointerId) { if (grab.far < 5 && e.type === 'pointerup') this.on.tap?.(grab.x, grab.y); grab = null; return; } const z = pads.get(e.pointerId); if (z) { pads.delete(e.pointerId); if (z === 'thumb') this.thumb = null; else if (!z.look) this.held[z] = false; else if (z.far < 9 && e.type === 'pointerup') this.on.poke?.(z.p.x, z.p.y); } else this.btn[e.button] = false; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { if (this.map) { const p = toPixels(e); this.on.wheel?.(-Math.sign(e.deltaY), p.x, p.y); } else this.throttle = clamp(this.throttle - Math.sign(e.deltaY) * 0.08, 0, 1); }, { passive: true });
  }

  #common(dt) {
    const k = this.keys, has = (...a) => a.some((c) => k.has(c)), dz = (v) => (Math.abs(v || 0) < 0.12 ? 0 : v), o = { x: (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0), y: (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0), has };
    o.typed = o.x || o.y; if (this.thumb) { o.x = (this.thumb.x - this.thumb.x0) / 30; o.y = -(this.thumb.y - this.thumb.y0) / 30; o.stick = true; }
    const pad = o.pad = navigator.getGamepads?.().find((g) => g && g.connected); o.b = (i) => !!pad?.buttons[i]?.pressed;
    if (pad) { const px = dz(pad.axes[0]), py = dz(pad.axes[1]); if (px || py) { o.x = px; o.y = -py; o.stick = true; this.mode = 'pad'; } o.lx = dz(pad.axes[2]); o.ly = dz(pad.axes[3]); const edge = (i, c) => { this.was ||= {}; if (o.b(i) && !this.was[i]) this.on.key?.(c); this.was[i] = o.b(i); }; edge(3, 'KeyC'); edge(9, 'KeyP'); edge(2, 'KeyE'); edge(8, 'KeyM'); edge(13, 'KeyL'); edge(12, 'KeyT'); }
    if (has('KeyR')) this.throttle = Math.min(1, this.throttle + dt * 0.7); if (has('KeyG')) this.throttle = Math.max(0, this.throttle - dt * 0.7);
    return o;
  }

  // Flying. `flight` tells us whether the wheels are on the ground.
  readPlane(out, dt, invert, flight) {
    const o = this.#common(dt), h = this.held, curve = (v) => { const a = Math.abs(v); return a < 0.05 ? 0 : Math.sign(v) * Math.pow((Math.min(1, a) - 0.05) / 0.95, 1.5); }; // gentle near the middle, strong at the edge
    let { x, y } = o; if (o.stick) { x = curve(x); y = curve(y); } if (o.typed) this.moved = 0; else if (this.mode === 'mouse' && !this.still && !this.touch && !o.stick) { x = curve(this.aim.x); y = curve(this.aim.y); if (flight.landed && flight.speed < flight.spec.lift) y = 0; }
    this.look = o.lx || o.ly ? { x: o.lx * 2, y: -o.ly } : o.has('KeyV') ? { x: Math.PI, y: 0 } : null;
    Object.assign(out, { x, y: invert && !flight.landed ? -y : y, yaw: (o.has('KeyE') ? 1 : 0) - (o.has('KeyQ') ? 1 : 0), boost: o.has('ShiftLeft', 'ShiftRight') || !!h.boost || o.b(7), brake: o.has('KeyX', 'KeyZ') || !!h.brake || o.b(6), gun: o.has('Space') || !!this.btn[0] || !!h.gun || o.b(0) || o.b(5), missile: o.has('KeyF') || !!this.btn[2] || !!h.missile || o.b(1) || o.b(4), throttle: this.throttle });
  }

  // Helicopter: keys move it, the mouse turns it and aims the gun
  readHeli(out, dt, invert) {
    const o = this.#common(dt), h = this.held, soft = (v) => { const a = Math.abs(v); return a < 0.1 ? 0 : Math.sign(v) * Math.pow((Math.min(1, a) - 0.1) / 0.9, 1.4); }, pad = !!o.pad && !this.thumb && o.stick; let turn = pad ? 0 : o.x, aim = 0;
    if (this.touch) aim = 0; else if (pad || o.lx || o.ly) { turn = o.lx || 0; aim = -(o.ly || 0); } else { turn = o.typed && o.x ? o.x : soft(this.aim.x); aim = this.aim.y; }
    this.look = o.has('KeyV') ? { x: Math.PI, y: 0 } : null; if (this.thumb) { turn = soft(o.x); }
    Object.assign(out, { x: turn, y: clamp(this.thumb ? soft(o.y) : o.y, -1, 1), yaw: pad ? o.x : (o.has('KeyR') ? 1 : 0) - (o.has('KeyQ') ? 1 : 0), aim: invert ? -aim : aim, lift: (o.has('Space') || h.up || o.b(7) ? 1 : 0) - (o.has('KeyX', 'KeyZ') || h.down || o.b(6) ? 1 : 0), boost: o.has('ShiftLeft', 'ShiftRight') || !!h.boost || o.b(10), gun: !!this.btn[0] || !!h.gun || o.has('KeyG') || o.b(0) || o.b(5), missile: !!this.btn[2] || !!h.missile || o.has('KeyF') || o.b(1) || o.b(4), brake: false, throttle: 0.5 });
  }

  // On foot and in anything with wheels or a hull
  readGround(out, dt, body) {
    const o = this.#common(dt), h = this.held, e = this.eye; this.look = null; e.idle += dt;
    if (o.lx || o.ly) { e.yaw += o.lx * dt * 2.6; e.pitch = clamp(e.pitch - o.ly * dt * 1.8, -1.35, 1.1); e.idle = 0; } if (this.mode === 'mouse' && !this.locked && !this.touch && this.edge.x) { e.yaw += this.edge.x * dt * 2.4; e.idle = 0; }
    const len = Math.hypot(o.x, o.y), n = len > 1 ? 1 / len : 1, foot = body.kind === 'foot';
    // Leave the mouse alone and the camera swings round behind you by itself.
    if (foot) { if (e.idle > 0.8 && Math.abs(o.x) > 0.1) e.yaw += o.x * dt * 1.5; } else if (e.idle > 1.1 && Math.abs(body.speed) > 1.5) { const d = Math.atan2(Math.sin(body.heading - e.yaw), Math.cos(body.heading - e.yaw)); if (Math.abs(d) < 2.4 || body.speed > 0) e.yaw += d * (1 - Math.exp(-2.8 * dt)); e.pitch += ((body.kind === 'ship' ? -0.2 : body.kind === 'sub' ? -0.12 : -0.15) - e.pitch) * (1 - Math.exp(-1.2 * dt)); }
    Object.assign(out, { x: foot ? o.x * n : clamp(o.x, -1, 1), y: foot ? o.y * n : clamp(o.y, -1, 1), run: o.has('ShiftLeft', 'ShiftRight') || o.b(7) || (o.stick && len > 0.85), boost: o.has('ShiftLeft', 'ShiftRight') || !!h.boost || o.b(7), jump: o.has('Space') || !!h.jump || o.b(0), brake: o.has('Space', 'KeyX') || !!h.brake || o.b(6), lift: (o.has('Space') || h.up || o.b(7) ? 1 : 0) - (o.has('KeyX', 'KeyZ') || h.down || o.b(6) ? 1 : 0), yaw: e.yaw });
  }
}
