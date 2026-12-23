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
  const options = { easy: true, invert: false, pixels: 0, sound: true, ...load() };
  const world = new World(7), game = new Game(world), view = new View(scene3d, world), hud = new Hud(overlay, world), sound = new Sound();
  sound.on = options.sound;
  const s = { screen: 'title', options, game, view, note: null, auto: 0 };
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

  const say = (t) => { s.note = { s: t, t: 2.2 }; };
  function start() { if (s.screen !== 'title') return; s.screen = 'play'; sound.start(); game.player.shield = 6; game.startFight(); game.player.flight.easy = options.easy; view.setMode('chase'); say(input.touch ? 'Slide your left thumb to steer' : 'Move the mouse to steer'); }
  function pause(on) { if (s.screen === 'title') return; s.screen = on ? 'pause' : 'play'; if (on) sound.hush(); }
  function camera() { view.setMode(VIEWS[(VIEWS.indexOf(view.mode) + 1) % VIEWS.length]); say({ chase: 'Chase camera', cockpit: 'Cockpit', top: 'Top-down' }[view.mode]); }
  const act = {
    start, resume: () => pause(false), pause: () => pause(true), camera: () => s.screen === 'play' && camera(),
    style: () => { options.easy = !options.easy; game.player.flight.easy = options.easy; }, invert: () => { options.invert = !options.invert; },
    pixels: () => { options.pixels = options.pixels >= 6 ? 0 : options.pixels + 1; resize(); }, sound: () => { options.sound = !options.sound; sound.mute(!options.sound); },
  };
  input.on.zone = (id) => { if (!act[id]) return false; act[id](); save(options); return true; };
  input.on.key = (c) => {
    if (s.screen === 'title') { if (c === 'Enter' || c === 'Space') start(); return; }
    if (c === 'KeyP' || c === 'Escape') pause(s.screen === 'play'); else if (c === 'KeyC') act.camera(); else if (c === 'KeyM') { act.sound(); save(options); say(options.sound ? 'Sound on' : 'Sound off'); } else if (c === 'KeyT') { act.style(); save(options); say(options.easy ? 'Easy controls' : 'Pro controls: full loops and rolls'); }
  };
  input.on.blur = () => pause(true);

  // One frame. Kept separate from the timer so tests can step the game by hand.
  function frame(dt) {
    if (s.screen === 'title') { const t = view.shared.uTime.value, p = game.player; p.input.x = Math.sin(t * 0.21) * 0.34; p.input.y = Math.sin(t * 0.33) * 0.07 + (150 - p.flight.pos.y) / 260; p.input.throttle = 0.45; }
    else if (s.screen === 'play') input.read(game.player.input, dt, options.invert);
    if (s.screen !== 'pause') game.update(dt);
    view.events(game.events); hud.events(game.events, game.player); sound.events(game.events, game.player); game.events.length = 0;
    if (s.screen === 'play') sound.engine(game.player.flight, game.player.alive);
    view.draw(game, s.screen === 'pause' ? 0 : dt, s.screen === 'play' ? input.look : null); hud.draw(s, dt);
  }

  let last = 0, slow = 0, seen = 0;
  function loop(now) {
    if (!s.stop) requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; frame(dt);
    // Slow computer? Use chunkier pixels instead of dropping frames.
    if (++seen > 40 && !options.pixels) { slow = slow * 0.97 + dt * 0.03; if (slow > 0.027 && view.h > 190 && s.auto < 3) { s.auto++; slow = 0; seen = 0; resize(); } }
  }
  resize(); $('loading').remove(); requestAnimationFrame(loop);
  window.planeGame = { s, frame, input, resize, stop() { s.stop = true; } };
}

// Let the "building" message appear before the heavy work starts.
requestAnimationFrame(() => setTimeout(() => {
  try { boot(); } catch (e) { console.error(e); $('loading').textContent = 'This game needs WebGL 2. Try the newest Chrome, Edge or Firefox with hardware acceleration turned on.'; }
}, 30));
