// Starts everything and runs the frame loop.
import { World } from './sim/world.js';
import { Game } from './sim/game.js';
import { View, VIEWS } from './render/view.js';
import { Hud } from './ui/hud.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id), scene3d = $('scene'), overlay = $('hud'), stage = $('stage');
const save = (o) => { try { localStorage.setItem('plane_game', JSON.stringify(o)); } catch { /* private window */ } };
const load = () => { try { return JSON.parse(localStorage.getItem('plane_game')) || {}; } catch { return {}; } };

function boot() {
  const options = { easy: true, invert: false, pixels: 0, sound: true, hunted: false, ...load() };
  const world = new World(7), game = new Game(world), view = new View(scene3d, world), hud = new Hud(overlay, world), sound = new Sound();
  sound.on = options.sound;
  const s = { screen: 'title', options, game, view, note: null, auto: 0, way: null, flown: 0, sat: 0 };
  const input = s.input = new Input(overlay, (e) => { const r = overlay.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * overlay.width, y: (e.clientY - r.top) / r.height * overlay.height, w: overlay.width }; });
  input.zones = () => hud.zones;

  // The picture is drawn small and blown up by a whole number, so every pixel stays square.
  function resize() {
    const dpr = devicePixelRatio || 1, W = Math.max(320, stage.clientWidth * dpr), H = Math.max(200, stage.clientHeight * dpr);
    const fit = Math.max(1, Math.round(Math.min(H / 290, W / (W > H ? 420 : 300)))), k = options.pixels ? options.pixels : fit + s.auto, w = Math.ceil(W / k), h = Math.ceil(H / k);
    for (const c of [scene3d, overlay]) { c.style.width = `${w * k / dpr}px`; c.style.height = `${h * k / dpr}px`; }
    view.resize(w, h); hud.resize(w, h); s.k = k;
  }
  addEventListener('resize', resize); new ResizeObserver(resize).observe(stage);

  const say = (t) => { s.note = { s: t, t: 2.6 }; };
  // Screens: title, play, pause, map. Only `play` moves the world and hides the mouse pointer.
  function show(screen) { s.screen = screen; const play = screen === 'play'; input.menu = !play; input.map = screen === 'map'; overlay.style.cursor = play ? 'none' : 'default'; if (!play) { sound.hush(); input.free(); input.keys.clear(); input.held = {}; } }
  function start(mode) { if (s.screen !== 'title') return; sound.start(); game.player.flight.easy = options.easy; if (mode === 'dogfight') { game.dogfight(); } else { game.explore(); game.hunted = !!options.hunted; } view.setMode('chase'); input.aim.x = input.aim.y = 0; input.eye.yaw = game.person.heading; input.eye.pitch = -0.14; show('play'); input.lock(); say(mode === 'dogfight' ? (input.touch ? 'Slide your left thumb to steer' : 'Move the mouse to steer') : 'Walk up to anything and get in'); }
  function camera() { view.setMode(VIEWS[(VIEWS.indexOf(view.mode) + 1) % VIEWS.length]); say({ chase: 'Behind', cockpit: game.ride ? 'From the seat' : 'Your own eyes', top: 'From above' }[view.mode]); }
  function use() {
    if (game.ride) { if (game.airborne) return; if (!game.leave()) say('Stop first'); return; }
    const v = game.nearRide(); if (v) game.enter(v);
  }
  const act = {
    explore: () => start('explore'), dogfight: () => start('dogfight'), resume: () => { show('play'); input.lock(); }, pause: () => s.screen === 'play' && show('pause'), camera: () => s.screen === 'play' && camera(), use: () => s.screen === 'play' && use(),
    bail: () => { if (game.airborne) game.leave(); }, gear: () => { if (game.airborne) { const f = game.ride.flight; f.gearDown = !f.gearDown; s.autoGear = true; say(f.gearDown ? 'Landing: slowing down' : 'Flying on'); } },
    openmap: () => { if (s.screen === 'title') return; hud.chart.open(game, hud.w, hud.h); show('map'); }, closemap: () => { show('play'); input.lock(); }, zoomin: () => hud.chart.zoom(1, hud.w / 2, hud.h / 2, hud.w, hud.h), zoomout: () => hud.chart.zoom(-1, hud.w / 2, hud.h / 2, hud.w, hud.h), clearway: () => { s.way = null; },
    hunted: () => { game.hunted = options.hunted = !game.hunted; }, rescue: () => { game.mode = 'explore'; game.hunted = !!options.hunted; game.rescue(); show('play'); input.lock(); },
    style: () => { options.easy = !options.easy; game.player.flight.easy = options.easy; }, invert: () => { options.invert = !options.invert; },
    pixels: () => { options.pixels = options.pixels >= 6 ? 0 : options.pixels + 1; resize(); }, sound: () => { options.sound = !options.sound; sound.mute(!options.sound); },
  };
  input.on.zone = (id) => { if (!act[id]) return false; act[id](); save(options); return true; };
  input.on.drag = (dx, dy) => hud.chart.drag(dx, dy); input.on.wheel = (d, x, y) => hud.chart.zoom(d, x, y, hud.w, hud.h); input.on.tap = (x, y) => { s.way = hud.chart.world_(x, y, hud.w, hud.h); };
  input.on.key = (c) => {
    if (s.screen === 'title') { if (c === 'Enter' || c === 'Space') start('explore'); return; }
    if (s.screen === 'map') { if (c === 'KeyM' || c === 'Escape' || c === 'KeyP') act.closemap(); return; }
    if (c === 'KeyP' || c === 'Escape') s.screen === 'play' ? show('pause') : act.resume(); else if (c === 'KeyM') act.openmap(); else if (s.screen !== 'play') return;
    else if (c === 'KeyE') use(); else if (c === 'KeyL') act.gear(); else if (c === 'KeyB') act.bail(); else if (c === 'KeyC') camera(); else if (c === 'KeyN') { act.sound(); save(options); say(options.sound ? 'Sound on' : 'Sound off'); } else if (c === 'KeyT') { act.style(); save(options); say(options.easy ? 'Easy flying' : 'Pro flying: full loops and rolls'); }
  };
  input.on.blur = () => { if (s.screen === 'play') show('pause'); };

  // One frame. Kept separate from the timer so tests can step the game by hand.
  function frame(dt) {
    const live = s.screen === 'play' || s.screen === 'title';
    if (s.screen === 'title') { const t = view.shared.uTime.value, p = game.player; p.input.x = Math.sin(t * 0.21) * 0.34; p.input.y = Math.sin(t * 0.33) * 0.07 + (150 - p.flight.pos.y) / 260; p.input.throttle = 0.45; game.ride.fuel = 1; }
    else if (s.screen === 'play') { if (game.flying) { input.readPlane(game.player.input, dt, options.invert, game.ride.flight); const f = game.ride.flight; s.flown = f.landed ? 0 : (s.flown || 0) + dt; if (f.landed) s.autoGear = false; if (s.flown > 1.5 && !s.autoGear && f.pos.y - world.surface(f.pos.x, f.pos.z) > 14) { f.gearDown = false; s.autoGear = true; } } else input.readGround(game.input, dt, game.body); s.sat = game.ride ? (s.sat || 0) + dt : 0; }
    if (live) game.update(dt);
    for (const e of game.events) { if (e.type === 'enter') { s.sat = 0; s.flown = 0; s.autoGear = false; input.eye.yaw = e.ride.heading; input.eye.idle = 9; input.aim.x = input.aim.y = 0; if (s.screen === 'play' && e.ride.spec.plane) input.mode = 'keys'; input.throttle = 0.6; } if (e.type === 'leave' || e.type === 'bail' || e.type === 'respawn') input.eye.yaw = game.body.heading; if (e.type === 'respawn') input.eye.pitch = -0.14; if (e.type === 'full') say('Tank full'); if (e.type === 'touchdown') say('Nice landing'); if (s.way && Math.hypot(game.body.pos.x - s.way.x, game.body.pos.z - s.way.z) % 16384 < 25) { s.way = null; say('You are here'); } }
    view.events(game.events); hud.events(game.events, game.player); sound.events(game.events, game.player); game.events.length = 0;
    if (s.screen === 'play') sound.engine(game, dt);
    if (s.screen !== 'map') view.draw(game, live ? dt : 0, input.eye, s.screen === 'play' ? input.look : null); hud.draw(s, dt);
  }

  let last = 0, slow = 0, seen = 0;
  function loop(now) {
    if (!s.stop) requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; frame(dt);
    // Slow computer? Use chunkier pixels instead of dropping frames.
    if (++seen > 40 && !options.pixels) { slow = slow * 0.97 + dt * 0.03; if (slow > 0.027 && view.h > 190 && s.auto < 3) { s.auto++; slow = 0; seen = 0; resize(); } }
  }
  overlay.style.cursor = 'default'; input.menu = true; resize(); $('loading').remove(); requestAnimationFrame(loop);
  window.planeGame = { s, frame, input, resize, stop() { s.stop = true; } };
}

// Let the "building" message appear before the heavy work starts.
requestAnimationFrame(() => setTimeout(() => {
  try { boot(); } catch (e) { console.error(e); $('loading').textContent = 'This game needs WebGL 2. Try the newest Chrome, Edge or Firefox with hardware acceleration turned on.'; }
}, 30));
