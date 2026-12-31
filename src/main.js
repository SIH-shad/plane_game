// Starts everything and runs the frame loop.
import { World } from './sim/world.js';
import { Game } from './sim/game.js';
import { View, VIEWS } from './render/view.js';
import { LEVELS } from './render/post.js';
import { Tuner, START } from './render/tune.js';
import { Hud } from './ui/hud.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Net } from './net/net.js';
import { Finder } from './net/find.js';
import { COLORS, BRIGHT } from './config.js';
import { gap } from './sim/places.js';
import { SpaceDesk, soft } from './ui/space.js';
import { SubDesk } from './ui/sub.js';
import { desks, solution, label } from './ui/deskpics.js';
import { SPEC } from './sim/sub.js';
import { Apollo } from './apollo/apollo.js';

const $ = (id) => document.getElementById(id), scene3d = $('scene'), overlay = $('hud'), stage = $('stage');
const save = (o) => { try { localStorage.setItem('plane_game', JSON.stringify(o)); } catch { /* private window */ } };
const load = () => { try { return JSON.parse(localStorage.getItem('plane_game')) || {}; } catch { return {}; } };

function boot() {
  const options = { easy: true, invert: false, quality: 0, sound: true, hunted: false, name: '', color: Math.floor(Math.random() * COLORS.length), ...load() };
  const world = new World(7), game = new Game(world), view = new View(scene3d, world), hud = new Hud(overlay, world), sound = new Sound();
  sound.on = options.sound;
  const s = { screen: 'title', options, game, view, note: null, auto: 0, way: null, flown: 0, sat: 0, finder: new Finder(), race: false, missileWarn: 0, copied: false };
  view.setChart(hud.chart); const desk = hud.desk; { let kept = null; try { kept = JSON.parse(localStorage.getItem('plane_game_space')); } catch { /* start with an empty sky */ } if (kept) game.space.load(kept); }
  const input = s.input = new Input(overlay, (e) => { const r = overlay.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * hud.w, y: (e.clientY - r.top) / r.height * hud.h, w: hud.w }; });
  input.zones = () => hud.zones;

  const tuner = new Tuner(LEVELS.length, Number.isInteger(options.auto) ? options.auto : START); s.auto = tuner.level;
  // The 3D picture and the writing on top are two sheets. Everything on top is laid out in units of k real pixels,
  // so it has the same size on every screen, and is drawn sharp. The 3D picture gets fewer pixels on slower computers.
  function resize() {
    const dpr = devicePixelRatio || 1, W = Math.max(320, Math.round(stage.clientWidth * dpr)), H = Math.max(200, Math.round(stage.clientHeight * dpr)), small = Math.min(W, H) / dpr < 560;
    const k = Math.max(1, Math.min(H / (small ? 290 : 330), W / (W > H ? (small ? 420 : 500) : 300))), w = W / k, h = H / k, level = s.level = LEVELS[options.quality ? options.quality - 1 : s.auto] || LEVELS[START], css = Math.min(1.5, dpr) / dpr, fit = Math.min(1, Math.sqrt(2.4e6 / (W * H * css * css))) * css * level.scale;
    for (const c of [scene3d, overlay]) { c.style.width = `${W / dpr}px`; c.style.height = `${H / dpr}px`; }
    // The sheet on top costs time too on very sharp screens, so there it gets a few pixels less
    const top = level === LEVELS[0] ? 1 : Math.min(1, Math.sqrt(2.6e6 / (W * H)));
    view.resize(w, h, Math.max(2, Math.round(W * fit)), Math.max(2, Math.round(H * fit)), level); hud.resize(w, h, k * top, Math.round(W * top), Math.round(H * top)); s.k = k;
  }
  addEventListener('resize', resize); new ResizeObserver(resize).observe(stage);

  const say = (t) => { s.note = { s: t, t: 2.6 }; };
  // ---------- the space centre ----------
  const spaceKey = () => (net ? `plane_game_space:${location.hash.slice(1).toLowerCase() || 'main'}` : 'plane_game_space'); let keep = 0;
  const keepSpace = () => { clearTimeout(keep); keep = setTimeout(() => { try { localStorage.setItem(spaceKey(), JSON.stringify(game.space.pack())); } catch { /* no room to save */ } }, 400); };
  function spaceOp(op) { if (net) return net.say({ k: 'space', op }); const r = game.space.apply(op, 'YOU'); if (!r) return; if (r.bad) return spaceNews('no', r.bad); game.space.take(r); spaceNews(r, true, 'YOU'); }
  function spaceNews(m, mine, who) {
    if (m === 'hello') { // the server may have slept and forgotten the sky: give it our copy
      if (!mine) return keepSpace(); let old = null; try { old = JSON.parse(localStorage.getItem(spaceKey())); } catch { /* nothing kept */ } if (!old) return; const clk = old.clk?.s === null ? undefined : old.clk; net.say({ k: 'space', op: { o: 'recall', clk, gone: old.gone } }); for (const q of (old.list || []).slice(0, 30)) { const t = { k: 'space', op: { o: 'recall', m: q } }; if (JSON.stringify(t).length < 60000) net.say(t); } if (old.pad) net.say({ k: 'space', op: { o: 'pad', d: old.pad.d, c: old.pad.c, b: old.pad.b || '' } }); return; }
    if (m === 'no') { if (s.screen === 'space') space.say(soft(mine), true); else say(soft(mine)); return; }
    keepSpace(); if (m.quiet) { if (s.screen === 'space') space.draw(); return; } if (m.o === 'launch' && !mine) chatLine('', -1, `${who} starts a rocket with ${m.m.n} on it`); if (m.o === 'launch' && mine && m.m.u === space.mine) { space.mine = null; watch(m.m.u); return; } space.changed(m, mine, who); if (s.screen === 'space' && mine && m.o === 'order') space.say('Sent. It answers'); if (s.screen === 'space' && m.o === 'clock' && mine && m.want > m.clk.k) space.say(`Not faster than × ${m.clk.k} while an engine is burning`);
  }
  const eyeWas = { on: false, yaw: 0, pitch: 0 }, borrowEye = () => { if (!eyeWas.on) Object.assign(eyeWas, { on: true, yaw: input.eye.yaw, pitch: input.eye.pitch }); }, returnEye = () => { if (eyeWas.on) { input.eye.yaw = eyeWas.yaw; input.eye.pitch = eyeWas.pitch; eyeWas.on = false; } };
  const space = new SpaceDesk($('space'), { game, view, send: spaceOp, watch: (u, home) => watch(u, true, home), close: () => act.resume(), camera: spaceCamera });
  function openSpace(tab) { borrowEye(); show('space'); space.open(tab); }
  function leaveSpace() { if (!space.shown) return; space.hide(); view.atPad = view.globe = false; view.shift = [0, 0]; view.fresh = true; returnEye(); }
  // Behind the panel you see the rocket on its pad, or the whole Earth
  function spaceCamera(tab) {
    const fly = tab === 'fly', was = view.globe; view.globe = fly; view.atPad = !fly; if (!fly) { input.eye.yaw = game.centre.c.heading - Math.PI / 2; input.eye.pitch = -0.02; return; } if (!was) { input.eye.yaw = 0.3; input.eye.pitch = -0.35; } const S = game.space.time(), R = Math.max(7.5, ...game.space.list.filter((m) => !space.pick || m.u === space.pick).map((m) => { const q = game.space.look(m, S); return q?.r && !q.over ? Math.min(60, Math.hypot(...q.r) / 1e6 * 1.08) : 0; })), a = view.w / view.h; view.dist = Math.min(150, R * 2.5 * (a < 1.3 ? 1.7 : 1.15));
  }
  function watch(u, back, home = false) { if (!game.space.find(u) || game.airborne) return; view.home = home || u === 'trial'; const b = back || s.screen === 'space'; if (s.screen === 'space') leaveSpace(); if (s.screen !== 'play') show('play'); borrowEye(); s.watchBack = b; view.watch = u; input.eye.yaw = game.centre.c.heading - Math.PI / 2; input.eye.pitch = -0.04; input.lock(); }
  function stopWatch() { if (!view.watch && !s.watching) return; view.watch = null; view.home = false; game.space.trial = null; s.watching = false; view.fresh = true; returnEye(); }
  const endWatch = () => { const b = s.watchBack, t = view.watch === 'trial'; stopWatch(); if (b) openSpace(t ? 'home' : 'fly'); }, toWatch = () => { const m = game.space.busy(); return m && !view.watch && game.player.alive && !game.airborne ? m : null; };

  // ---------- the submarine ----------
  const sub = new SubDesk($('sub'), { game, view, order: (o) => game.boatOrder(o), close: () => act.resume(), helm: () => takeHelm(), scope: () => lookOut(), note: (t, done) => { if (t) { say(t); s.lessonDone = true; } sound.tick(!!done); } });
  view.paint = (c, P, g, v) => desks(c, P, g, v);
  // ---------- Apollo 11: a flight of its own ----------
  let before = 'play'; const apollo = new Apollo({ view, input, sound, root: $('apollo'), hud: $('ahud'), area: overlay, away: () => { returnEye(); show(before); if (before === 'play') input.lock(); } }); s.apollo = apollo;
  function openBoat(tab) { if (!game.boat) return; show('boat'); sub.open(tab); }
  function takeHelm() { const v = game.boat; if (!v) return; if (game.ride === v) { act.resume(); return; } const w = v.seats?.[0]; if (net && w && w !== net.id) { sub.say(`${net.nameOf(w)} is at the helm`, true); return; } act.resume(); if (net) net.sit(v); else game.enter(v); }
  // Up with the periscope, and look
  function lookOut() { const v = game.boat; if (!v) return; if (v.keel > SPEC.scope + 1) { (s.screen === 'boat' ? (t) => sub.say(t, true) : say)('Too deep. Go to 18 metres first'); return; } if (s.screen !== 'play') act.resume(); game.boatOrder({ a: 'scope', v: true }); view.scope = true; view.zoom = 1; view.fresh = true; input.eye.yaw = game.sonar.target ? game.sonar.target.bearing : v.heading; input.eye.pitch = 0; sub.L.looked = true; }
  function mark() { const v = game.boat, e = input.eye; let best = null, bd = 0.09; for (const t of game.sonar.sources(game, v)) { if (t.y < -6) continue; const dx = gap(t.x - v.pos.x), dz = gap(t.z - v.pos.z), d = Math.hypot(dx, dz), a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, -dz) - e.yaw), Math.cos(Math.atan2(dx, -dz) - e.yaw))) - (t.half || 5) / Math.max(40, d); if (d < 9000 && a < bd && v.S.scope > 0.9) { bd = a; best = t; } } if (!best) { say('No ship in the middle of the picture'); return; } game.sonar.mark(best.key); sound.tick(false); }
  // Fire the next torpedo at the chosen ship
  function fireNext() {
    const v = game.boat, S = v.S, a = solution(game, v), ready = S.tubes.findIndex((t) => t.s === 4); if (!a) return say(game.sonar.list().length ? 'Choose a target first: T' : 'No target. Listen with the sonar'); if (a.no) return say('It is faster than a torpedo'); if (a.far) return say('Too far. A torpedo runs 9 km'); if (a.land) return say('Land or shallow water is in the way');
    if (ready < 0) { const i = S.tubes.findIndex((t) => t.s === 2); if (i < 0) return say(S.tubes.some((t) => t.s === 3 || t.s === 1) ? 'The tube is not ready yet' : 'All tubes are empty. Load them: G, Fire'); game.boatOrder({ a: 'flood', i }); return say(`Flooding tube ${i + 1}`); } sub.L.fired = true; game.boatOrder({ a: 'fire', i: ready, h: a.head, d: a.dep, arm: a.arm, key: a.t.key }); say(`Torpedo to ${label(a.t).toLowerCase()}, ${Math.round(a.t.range / 100) / 10} km`);
  }
  function nextShip() { const L = game.sonar.list().filter((c) => !c.lost && ['ship', 'boat', 'sub', 'raft', 'own?'].includes(c.kind)); if (!L.length) return say('You hear no ship'); const i = L.findIndex((c) => c.key === game.sonar.pick), c = L[(i + 1) % L.length]; game.sonar.pick = c.key; say(`Target: ${label(c).toLowerCase()}`); }
  const leaveBoat = () => { if (view.scope) { view.scope = false; view.fresh = true; input.eye.yaw = game.ride ? game.boat.heading : game.person.heading; input.eye.pitch = -0.1; return; } if (game.ride?.spec.sub) game.leave(); };

  const box = $('join'), told = $('told'), who = $('who'), log = $('log'), say_ = $('say'), lineIn = $('line'); let net = null;
  // Screens: title, play, pause, map. Only `play` moves the world and hides the mouse pointer.
  function show(screen) { s.screen = screen;
    const play = screen === 'play'; input.menu = !play; input.map = screen === 'map' || screen === 'desk' || screen === 'space' || screen === 'boat' || screen === 'apollo'; if (screen !== 'space') leaveSpace(); if (screen !== 'boat' && sub.shown) { sub.hide(); view.lookOut = false; view.shift = [0, 0]; view.fresh = true; } if (screen !== 'play') stopWatch(); overlay.style.cursor = play ? 'none' : 'default'; log.style.display = play ? '' : 'none'; if (!play) { sound.hush(); input.free(); input.keys.clear(); input.held = {}; } }
  function start(mode) { if (s.screen !== 'title') return; sound.start(); game.player.flight.easy = options.easy; if (mode === 'dogfight') { game.dogfight(); } else { game.explore(); game.hunted = !!options.hunted; } view.setMode('chase'); input.aim.x = input.aim.y = 0; input.eye.yaw = game.person.heading; input.eye.pitch = -0.14; show('play'); input.lock(); say(mode === 'dogfight' ? (input.touch ? 'Slide your left thumb to steer' : 'Move the mouse to steer') : 'Walk up to anything and get in'); }
  // ---------- playing with friends ----------
  COLORS.forEach((c, i) => { const r = document.createElement('input'); r.type = 'radio'; r.name = 'jacket'; r.value = i; r.style.background = c; r.checked = i === options.color; r.setAttribute('aria-label', `Colour ${i + 1}`); $('jackets').append(r); });
  function askName() { box.classList.add('on'); who.value = options.name; told.textContent = ''; setTimeout(() => who.focus(), 60); }
  function closeName() { box.classList.remove('on'); overlay.focus(); }
  $('nojoin').onclick = closeName;
  box.firstElementChild.addEventListener('submit', async (e) => {
    e.preventDefault(); if (s.joining) return; const name = who.value.trim(); if (!name) return; s.joining = true; options.name = name; options.color = +(document.querySelector('[name=jacket]:checked')?.value || 0); save(options); sound.start();
    const F = s.finder; if (F.state !== 'up') { told.textContent = 'The server is waking up. This takes about a minute...'; if (F.state === 'off') F.look(); while (F.state === 'looking' && box.classList.contains('on')) await new Promise((r) => setTimeout(r, 300)); }
    if (F.state === 'up' && box.classList.contains('on')) {
      told.textContent = 'Joining...'; net = new Net(game, { note, warn: () => { s.missileWarn = 2.6; }, war: warNews, space: spaceNews, chat: chatLine, link: (st, why) => { if (st === 'again') chatLine('', -1, 'Connection lost. Trying again...'); else if (st === 'on' && why) chatLine('', -1, 'Connected again'); }, race: raceNews, wreck: wreckNews });
      const r = await net.connect(F.socket, { name, color: options.color, room: location.hash.slice(1) }); if (r === 'ok') { game.player.flight.easy = options.easy; game.online(net, net.id - 1); view.setMode('chase'); view.setJacket(options.color); input.eye.yaw = game.person.heading; input.eye.pitch = -0.14; closeName(); show('play'); input.lock(); chatLine('', -1, `Welcome, ${net.name}. ${input.touch ? 'Tap CHAT to talk.' : 'Enter: chat. Tab: players.'}`); } else { net = null; told.textContent = { full: 'The world is full right now (20 players). Try again soon.', old: 'Your page is an old version. Press Ctrl+Shift+R and try again.' }[r] || 'Could not reach the world. Try again.'; }
    } else if (F.state === 'old') told.textContent = 'The game was just updated. Press Ctrl+Shift+R and try again in a minute.'; else if (box.classList.contains('on')) told.textContent = 'The server did not answer. Try again in a minute.'; s.joining = false;
  });
  const note = (t, bottom) => (bottom ? say(t) : chatLine('', -1, t)); let quietAt = 0;
  function chatLine(name, color, t) { const p = document.createElement('p'); if (name) { const b = document.createElement('b'); b.textContent = name; b.style.color = color >= 0 ? BRIGHT(color) : '#ffcb52'; p.append(b); } p.append(t); if (color < 0) p.style.color = '#cdbfe0'; log.append(p); while (log.children.length > 7) log.firstChild.remove(); log.classList.remove('old'); clearTimeout(quietAt); quietAt = setTimeout(() => log.classList.add('old'), 11000); }
  function openChat() { if (!net || s.screen !== 'play') return; say_.style.display = 'block'; log.classList.add('open'); input.keys.clear(); input.thumb = null; lineIn.focus(); setTimeout(() => { if (say_.style.display !== 'none') lineIn.focus(); }, 60); }
  function closeChat() { say_.style.display = 'none'; log.classList.remove('open'); lineIn.value = ''; overlay.focus({ preventScroll: true }); }
  say_.addEventListener('submit', (e) => { e.preventDefault(); const t = lineIn.value.trim(); if (t) net.chat(t); closeChat(); }); lineIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChat(); }); lineIn.addEventListener('blur', () => say_.style.display !== 'none' && closeChat());
  function wreckNews(m) { const by = m.by && net.nameOf(m.by); for (const id of m.riders) chatLine('', -1, by ? `${by} ${m.how === 'sunk' ? 'sank' : 'shot down'} ${net.nameOf(id)}` : `${net.nameOf(id)} ${{ splash: 'hit the water', sunk: 'lost a ship', wreck: 'wrecked a car' }[m.how] || 'crashed'}`); }

  function warNews(m) { if (m.what === 'part') { if (Math.hypot(gap(m.F.f.x - game.body.pos.x), gap(m.F.f.z - game.body.pos.z)) < 60) say(`${m.by} fitted a part. ${m.F.parts} of 4`); } else if (m.what === 'launch') { if (!m.mine) chatLine('', -1, `${m.by} launched a missile from ${m.F.f.name}`); } else if (!m.mine) chatLine('', -1, `${m.by} destroyed ${m.t.name}`); }

  // Races: from wherever you are, to a marker on the map, in the same kind of vehicle
  function startRace() {
    const v = game.ride; if (!v || game.seat) { say('Get in a car, boat or plane first'); return; } const p = v.pos, P = world.places, L = v.spec.sea ? P.ports : v.kind === 'heli' ? [...P.bases, ...P.forts] : v.spec.plane ? P.bases : P.towns, far = (o) => Math.hypot(gap(o.x - p.x), gap(o.z - p.z)), min = v.spec.plane ? 3000 : 1300;
    const to = s.way ? { ...s.way, name: 'THE MARKER' } : [...L].filter((o) => far(o) > min).sort((a, b) => far(a) - far(b))[0]; if (far(to) < 250) { say('Put the marker further away'); return; } net.say({ k: 'race', x: to.x, z: to.z, label: to.name });
  }
  function raceNews(r, was) { s.race = !!r && r.in.includes(net.id) && r.phase !== 'over'; if (r && r.phase === 'lobby' && !was) chatLine('', -1, `${net.nameOf(r.host)} starts a race to ${r.label}`); if (s.race && r.phase !== was?.phase) { s.way = { x: r.x, z: r.z }; s.done = false; if (r.phase === 'count' || r.phase === 'go') sound.tick(r.phase === 'go'); } if (r?.phase === 'over' && s.wayRace) s.way = null; s.wayRace = s.race; }

  // ---------- choosing where to bomb ----------
  const bombing = () => game.ride?.kind === 'bomber' && !game.seat && game.airborne;
  function choose(p, r) { if (!p) { say('Point at the ground'); return; } const t = game.war.near(p, r); s.way = t || { x: p.x, z: p.z, name: 'YOUR SPOT' }; s.seen = t ? [t.name] : []; view.held = true; view.locked = null; sound.tick(false); say(t ? `Target: ${t.name}` : 'Spot chosen'); }
  function nextTarget() { // the nearest one you have not looked at yet
    const me = game.body.pos, f = game.ride.flight, d = (o) => { const x = gap(o.x - me.x), z = gap(o.z - me.z), a = x * Math.sin(f.heading) - z * Math.cos(f.heading); return Math.hypot(x, z) + (a < 900 ? 7000 : Math.abs(x * Math.cos(f.heading) + z * Math.sin(f.heading))); }, L = [...game.war.targets.filter((t) => t.alive && !t.air), ...game.war.contacts().filter((k) => k.o && !k.air)].filter((o) => d(o) < 16000).sort((a, b) => d(a) - d(b)); if (!L.length) return; s.seen ||= []; let t = L.find((o) => !s.seen.includes(o.name)); if (!t) { s.seen = []; t = L[0]; } const seen_ = [...s.seen, t.name]; choose(t, 5); s.seen = seen_;
  }
  function camera() { if (view.scope) { view.zoom = view.zoom > 1 ? 1 : 2; return; } const V = game.cabin && !game.ride ? ['cockpit', 'chase'] : bombing() ? ['chase', 'top', 'cockpit'] : VIEWS; view.setMode(V[(V.indexOf(view.mode) + 1) % V.length]); say({ chase: 'Behind', cockpit: game.ride?.spec.sub ? 'In the control room' : game.ride ? 'From the seat' : 'Your own eyes', top: game.ride?.kind === 'bomber' && game.airborne ? (input.touch ? 'Bombsight: tap the spot to bomb' : 'Bombsight: move the mouse, click to choose') : 'From above' }[view.mode]); }
  function use() {
    if (view.scope || game.ride?.spec.sub) return leaveBoat(); const b = game.boatAction(); if (b) { if (b.no) return; const p = b.go(); if (p === 'helm') takeHelm(); else if (p === 'scope') lookOut(); else if (p) openBoat(p); return; } if (game.cabin) return;
    if (game.ride) { if (game.airborne) return; if (!game.leave()) say('Stop first'); return; }
    const c = game.centre.action(); if (c) return openSpace(); const a = game.war.action(); if (a) { if (a.go() === 'console') { desk.open(game.war.forts.find((F) => F.f === game.war.cave(game.person.pos)), game); show('desk'); } return; }
    const v = game.nearRide(); if (!v) return; if (net) net.sit(v); else game.enter(v);
  }
  const launch = () => { if (!desk.wrong) game.war.launch(desk.F, desk.set, desk.aim, desk.track); }, stopRide = () => { view.follow = null; view.fresh = true; };
  const rate = (k) => spaceOp({ o: 'rate', k });
  const swap = () => { const m = view.watch && game.space.find(view.watch); if (m && m !== game.space.trial && m.f?.back) view.home = !view.home; }, again = () => { const m = game.space.trial; if (m) { m.t0 = Date.now() + 1200; if (net) m.t0 = net.wall() + 1200; m.boomB = false; } };
  const act = { apollo: () => { before = s.screen === 'title' ? 'title' : 'play'; sound.start(); borrowEye(); show('apollo'); apollo.open(); }, boatpanel: () => openBoat(), boatfire: () => game.ride && fireNext(), boatscope: () => lookOut(), scopezoom: () => { view.zoom = view.zoom > 1 ? 1 : 2; }, mark: () => mark(), tosub: () => { game.mode = 'explore'; const at = game.body.pos, Q = world.places.subs, far = (q) => Math.hypot(gap(q.x - at.x), gap(q.z - at.z)), home = (i) => { const v = game.vehicles.filter((o) => o.spec.sub)[i]; return v.alive && Math.hypot(gap(v.pos.x - Q[i].x), gap(v.pos.z - Q[i].z)) < 60 ? 0 : 1e5; }; const i = [...Q.keys()].sort((a, b) => home(a) + far(Q[a]) - home(b) - far(Q[b]))[0]; game.toQuay(i); show('play'); input.lock(); }, swap, again, endwatch: () => endWatch(), launchwatch: () => { const m = toWatch(); if (m) watch(m.u); }, x1: () => rate(1), x10: () => rate(10), x100: () => rate(100), x1000: () => rate(1000), nexttarget: () => bombing() && nextTarget(), bombsight: () => { if (bombing()) { view.setMode(view.mode === 'top' ? 'chase' : 'top'); } }, launch, nothing: () => {}, stopride: stopRide, leavedesk: () => act.resume(), deskin: () => desk.zoom(1), deskout: () => desk.zoom(-1),
    explore: () => start('explore'), dogfight: () => start('dogfight'), resume: () => { show('play'); input.lock(); }, pause: () => s.screen === 'play' && show('pause'), camera: () => s.screen === 'play' && camera(), use: () => s.screen === 'play' && (view.follow ? stopRide() : view.watch ? endWatch() : use()),
    bail: () => { if (game.airborne) game.leave(); }, gear: () => { if (game.airborne && !game.seat && game.ride.kind !== 'heli') { const f = game.ride.flight; f.gearDown = !f.gearDown; s.autoGear = true; say(f.gearDown ? 'Landing: slowing down' : 'Flying on'); } },
    openmap: () => { if (s.screen === 'title') return; hud.chart.open(game, hud.w, hud.h); show('map'); }, closemap: () => { show('play'); input.lock(); }, zoomin: () => hud.chart.zoom(1, hud.w / 2, hud.h / 2, hud.w, hud.h), zoomout: () => hud.chart.zoom(-1, hud.w / 2, hud.h / 2, hud.w, hud.h), clearway: () => { s.way = null; },
    online: askName, players: () => net && show('players'), chat: openChat, race: () => { show('play'); input.lock(); startRace(); }, joinrace: () => net?.say({ k: 'racejoin' }), quit: () => { net.close(); location.reload(); },
    invite: () => { navigator.clipboard?.writeText(location.href).then(() => { s.copied = true; setTimeout(() => { s.copied = false; }, 2500); }, () => {}); },
    hunted: () => { game.hunted = options.hunted = !game.hunted; }, rescue: () => { game.mode = 'explore'; game.hunted = !!options.hunted; game.rescue(); show('play'); input.lock(); },
    style: () => { options.easy = !options.easy; game.player.flight.easy = options.easy; }, invert: () => { options.invert = !options.invert; },
    quality: () => { options.quality = (options.quality + 1) % (LEVELS.length + 1); resize(); }, fps: () => { options.fps = !options.fps; }, sound: () => { options.sound = !options.sound; sound.mute(!options.sound); },
  };
  input.on.zone = (id) => { if (id.startsWith('sat:')) { space.pick = id.slice(4); space.preview = null; space.draw(); return true; } if (id.startsWith('d:')) { desk.press(id.slice(2)); return true; } if (id.startsWith('visit:')) { const o = game.others.get(+id.slice(6)); if (o) { const near = game.visit(o); show('play'); input.lock(); say(near ? `You are with ${o.name}` : `${o.name} is out of reach. This is the airport nearest to them`); } return true; } if (id === 'up' || id === 'down' || !act[id]) return false; act[id](); save(options); return true; };
  input.on.drag = (dx, dy) => (s.screen === 'apollo' ? apollo.drag(dx * s.k / (devicePixelRatio || 1), dy * s.k / (devicePixelRatio || 1)) : s.screen === 'space' || s.screen === 'boat' ? void (input.eye.yaw -= dx * 0.008, input.eye.pitch = Math.max(-1.3, Math.min(view.globe ? 1.3 : 0.25, input.eye.pitch - dy * 0.008))) : s.screen === 'desk' ? desk : hud.chart).drag(dx, dy); input.on.wheel = (d, x, y) => (s.screen === 'boat' || s.screen === 'apollo' ? 0 : s.screen === 'space' ? void (view.dist = Math.max(9, Math.min(180, view.dist * (d > 0 ? 0.87 : 1.15)))) : s.screen === 'desk' ? desk.zoom(d) : hud.chart.zoom(d, x, y, hud.w, hud.h)); input.on.tap = (x, y) => { if (s.screen === 'apollo') return apollo.tap(x, y, hud.w, hud.h); if (s.screen === 'space' || s.screen === 'boat') return; if (s.screen === 'desk') return desk.tap(x, y); const p = hud.chart.world_(x, y, hud.w, hud.h); if (!bombing()) { s.way = p; return; } const q = hud.chart.world_(x + 8, y, hud.w, hud.h); choose(p, Math.abs(gap(q.x - p.x))); };
  input.on.click = (b) => { if (s.screen === 'play' && view.scope) { if (b === 0) mark(); else view.zoom = view.zoom > 1 ? 1 : 2; return; } if (b === 0 && s.screen === 'play' && bombing() && !view.follow) { if (view.mode === 'top') choose(view.spot(0.5, 0.5), 60); else say('Press C for the bombsight, then click a spot'); } };
  input.on.poke = (x, y) => { if (s.screen === 'play' && bombing()) choose(view.spot(x / hud.w, y / hud.h), 90); };
  input.on.key = (c) => {
    if (s.screen === 'apollo') return apollo.key(c);
    if (s.screen === 'title') { if (c === 'Enter' || c === 'Space') s.finder.state === 'up' ? askName() : start('explore'); return; }
    if (s.screen === 'map') { if (c === 'KeyM' || c === 'Escape' || c === 'KeyP') act.closemap(); return; }
    if (s.screen === 'space') { if (c === 'Escape' || c === 'KeyE') act.resume(); return; } if (view.watch && s.screen === 'play') { const k = /^(?:Digit|Numpad)([1-4])$/.exec(c); if (k) return view.watch === 'trial' ? undefined : rate(10 ** (k[1] - 1)); if (c === 'KeyB') return swap(); if (c === 'KeyR') return again(); if (c === 'KeyE' || c === 'Space' || c === 'Escape') return endWatch(); if (!['Enter', 'KeyN', 'KeyP'].includes(c)) return; }
    if (s.screen === 'boat') { if (c === 'Escape' || c === 'KeyE' || c === 'KeyG') act.resume(); return; }
    if (game.boat && s.screen === 'play') { if (c === 'KeyG') return openBoat(); if (c === 'KeyV') return view.scope ? leaveBoat() : lookOut(); if (c === 'KeyT') return nextShip(); if (c === 'KeyF' && (game.ride || view.scope)) return fireNext(); if (c === 'KeyQ' && game.ride) { game.boatOrder({ a: 'ping' }); return say('Ping. Everyone within 5 km knows where you are'); } if (c === 'KeyB' || c === 'KeyL') return; }
    if (s.screen === 'desk') { if (c === 'Escape' || c === 'KeyE' || c === 'KeyP') act.resume(); else if (c === 'KeyL') launch(); else desk.key(c); return; } if (view.follow && (c === 'KeyE' || c === 'Space')) return stopRide();
    if (s.screen === 'players' && c === 'Tab') return act.resume();
    if (c === 'KeyP' || c === 'Escape') s.screen === 'play' ? show('pause') : act.resume(); else if (c === 'KeyM') act.openmap(); else if (s.screen !== 'play') return;
    else if (c === 'Enter') openChat(); else if (c === 'Tab') act.players(); else if (c === 'KeyJ') { if (toWatch() && net?.race?.phase !== 'lobby') act.launchwatch(); else act.joinrace(); }
    else if (c === 'KeyE') use(); else if (c === 'KeyL') act.gear(); else if (c === 'KeyB') act.bail(); else if (c === 'KeyC') camera(); else if (c === 'KeyN') { act.sound(); save(options); say(options.sound ? 'Sound on' : 'Sound off'); } else if (c === 'KeyT' && bombing()) nextTarget(); else if (c === 'KeyT') { act.style(); save(options); say(options.easy ? 'Easy flying' : 'Pro flying: full loops and rolls'); }
  };
  input.on.blur = () => { if (s.screen === 'apollo') return apollo.blur(); if (s.screen === 'play') show('pause'); };

  // One frame. Kept separate from the timer so tests can step the game by hand.
  const IDLE = { x: 0, y: 0, yaw: 0, run: false, jump: false, boost: false, brake: false, gun: false, missile: false, lift: 0 };
  let eyeX = 0, eyeY = 0;
  function frame(dt) {
    if (s.screen === 'apollo') { if (net) { net.frame(dt); Object.assign(game.input, IDLE, { yaw: game.input.yaw, brake: true }); Object.assign(game.player.input, IDLE); game.update(dt); game.events.length = 0; net.send(document.hidden); } apollo.frame(dt); hud.draw(s, dt); if (options.fps) hud.speed(s); return; }
    // In the bombsight the mouse looks around, and the keys fly
    const E = input.eye, inSight = bombing() && view.mode === 'top' && s.screen === 'play', pad = inSight && input.look; input.still = inSight; view.gazeTurn.x = inSight ? E.yaw - eyeX + (pad ? pad.x * dt * 0.8 : 0) : 0; view.gazeTurn.y = inSight ? E.pitch - eyeY + (pad ? pad.y * dt * 0.8 : 0) : 0; if (inSight) E.pitch = -0.14; eyeX = E.yaw; eyeY = E.pitch;
    if (bombing()) { if (s.way && !game.war.keep(s.way)) { s.way = null; say('Target gone. Choose another'); } game.war.pick = s.way; } else game.war.pick = null;
    const live = s.screen === 'play' || s.screen === 'title' || s.screen === 'desk' || s.screen === 'space' || s.screen === 'boat' || !!net; if (net) net.frame(dt); if (s.watching && !view.watch) stopWatch(); s.watching = !!view.watch; s.toWatch = toWatch(); { const q = view.watch && view.watch !== 'trial' && view.seenNow; if (q?.booster && !q.over && q.v[2] < 0 && q.h < 16000 && game.space.rate > 1) { if (s.slowed !== view.watch) { s.slowed = view.watch; rate(1); } } else if (q?.booster && q.h > 30000) s.slowed = null; } /* nobody should miss the landing */ view.pick = space.pick; if (game.boat) { game.listening = sub.shown && sub.tab === 'sonar'; s.step = sub.study(); if (s.lessonDone && !sub.shown && (s.lessonWait = (s.lessonWait || 0) + dt) > 3) { s.lessonDone = false; s.lessonWait = 0; sub.next(); } s.aboard = (s.aboard || 0) + dt; } if (s.screen === 'boat') { if (!game.boat) act.resume(); sub.tick(); } if (s.screen === 'space' || s.screen === 'boat') { const p = s.screen === 'boat' ? sub.root : space.root, W = stage.clientWidth, H = stage.clientHeight; view.shift = p.offsetWidth > W * 0.9 ? [0, p.offsetHeight / H / 2] : [p.offsetWidth / W / 2, 0]; } space.tick();
    if (s.screen === 'title') { const t = view.shared.uTime.value, p = game.player; p.input.x = Math.sin(t * 0.21) * 0.34; p.input.y = Math.sin(t * 0.33) * 0.07 + (150 - p.flight.pos.y) / 260; p.input.throttle = 0.45; game.ride.fuel = 1; }
    else if (view.follow || view.watch) { Object.assign(game.input, IDLE, { yaw: game.input.yaw, brake: true }); } else if (s.screen === 'play') { if (game.flying && game.ride.kind === 'heli') { input.readHeli(game.player.input, dt, options.invert); s.flown = game.ride.flight.landed ? 0 : (s.flown || 0) + dt; } else if (game.flying) { input.readPlane(game.player.input, dt, options.invert, game.ride.flight); if (game.ride.kind === 'bomber') game.player.input.gun = input.keys.has('Space'); const f = game.ride.flight; s.flown = f.landed ? 0 : (s.flown || 0) + dt; if (f.landed) s.autoGear = false; if (!game.seat && s.flown > 1.5 && !s.autoGear && f.pos.y - world.surface(f.pos.x, f.pos.z) > 14) { f.gearDown = false; s.autoGear = true; } } else input.readGround(game.input, dt, game.body);
      const r = net?.race; if (s.race && r?.phase === 'count' && !game.airborne) { Object.assign(game.input, { x: 0, y: 0, brake: true, boost: false }); Object.assign(game.player.input, { x: 0, y: 0, boost: false }); }
      if (s.race && r?.phase === 'go' && !s.done && Math.hypot(gap(r.x - game.body.pos.x), gap(r.z - game.body.pos.z)) < { land: 26, sea: 55, air: 110, heli: 60 }[r.cls]) { s.done = true; net.say({ k: 'finish' }); sound.tick(true); } s.sat = game.ride ? (s.sat || 0) + dt : 0; }
    else if (net || s.screen === 'desk' || s.screen === 'space' || s.screen === 'boat') { Object.assign(game.input, IDLE, { yaw: game.input.yaw, brake: true }); Object.assign(game.player.input, IDLE); }
    if (live) game.update(dt); if (game.turned) { input.eye.yaw += game.turned; game.turned = 0; } if (net) net.send(document.hidden);
    for (const e of game.events) { if (e.type === 'aboard') { if (view.mode !== 'cockpit') view.setMode('cockpit'); input.eye.yaw = game.person.heading; input.eye.pitch = -0.08; input.eye.idle = 9; s.aboard = 0; continue; } if (e.type === 'ashore') { view.setMode('chase'); input.eye.yaw = game.person.heading; continue; } if (e.type === 'torpedoed') { if (e.name) sub.L.hit = true; continue; } if (e.type === 'ping' && game.boat) { const t = game.sonar.target; e.echo = t?.range || 1400; if (e.who) say(`${e.who} sent a ping`); continue; } if (e.type === 'enter' && e.ride.spec.sub) view.setMode('chase'); if (e.type === 'launch' && e.shot.mine) { view.follow = e.shot; e.shot.gone = 0; if (s.screen === 'desk') { show('play'); input.lock(); } } if (e.type === 'lift') { input.eye.yaw = game.person.heading; input.eye.pitch = -0.14; say(e.down ? 'Missile base' : 'Back outside'); } if (e.type === 'fit' && e.done) say('The missile is complete'); if (e.type === 'enter') { s.sat = 0; s.flown = 0; s.autoGear = false; input.eye.yaw = e.ride.heading; input.eye.idle = 9; input.aim.x = input.aim.y = 0; if (s.screen === 'play' && e.ride.spec.plane && e.ride.kind !== 'heli') input.mode = 'keys'; input.throttle = 0.6; } if (e.type === 'kill' && net && e.pilot === game.player) game.player.kills = net.card?.kills || 0; if (e.type === 'leave' || e.type === 'bail' || e.type === 'respawn') input.eye.yaw = game.body.heading; if (e.type === 'respawn') { input.eye.pitch = -0.14; if (view.mode === 'cockpit') view.setMode('chase'); } if (e.type === 'full') say('Tank full'); if (e.type === 'touchdown') say('Nice landing'); }
    if (s.way && !s.race && !bombing() && Math.hypot(gap(game.body.pos.x - s.way.x), gap(game.body.pos.z - s.way.z)) < 14) { s.way = null; say('You are here'); }
    view.events(game.events); hud.events(game.events, game.player); sound.events(game.events, game.player); game.events.length = 0;
    if (s.screen === 'play') sound.engine(game, dt); { const R = view.rumble, live_ = s.screen === 'play' || s.screen === 'space', b = live_ && game.space.busy(), n = b ? Math.ceil(b.jobs[0].at - game.space.time()) : 0; sound.rocket(live_ ? R.loud : 0); if (n !== s.count) { s.count = n; if (n >= 0 && n <= 10 && b && (view.watch || s.screen === 'space' || game.centre.far(game.body.pos) < 2500)) sound.tick(n === 0); } }
    if (s.screen !== 'map' && s.screen !== 'desk') view.draw(game, live ? dt : 0, input.eye, s.screen === 'play' ? input.look : null); hud.draw(s, dt); if (options.fps) hud.speed(s);
  }

  // In a hidden tab the browser stops drawing. Keep your body in the shared world going, slowly.
  setInterval(() => { if (!net || !document.hidden) return; Object.assign(game.input, IDLE, { brake: true }); Object.assign(game.player.input, IDLE); for (let i = 0; i < 10; i++) { net.frame(0.1); game.update(0.1); } game.events.length = 0; net.send(true); }, 1000);

  let last = 0; { const x = view.gl.getContext(), e = x.getExtension('WEBGL_debug_renderer_info'), name = String(x.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : x.RENDERER)); if (/swiftshader|llvmpipe|basic render/i.test(name)) $('slow').hidden = false; }
  function loop(now) {
    if (!s.stop) requestAnimationFrame(loop);
    const gone = (now - last) / 1000 || 0.016; last = now; frame(Math.min(0.05, gone));
    // Every computer is different: pick the nicest picture that stays smooth. The big menus are not a fair test.
    s.fps = tuner.fps; if (['map', 'desk', 'space', 'boat'].includes(s.screen) || view.watch || (s.screen === 'apollo' && (apollo.book.shown || !apollo.stage))) return; if (tuner.frame(gone) && !options.quality) { s.auto = options.auto = tuner.level; save(options); resize(); }
  }
  overlay.style.cursor = 'default'; input.menu = true; resize(); $('loading').remove(); requestAnimationFrame(loop);
  window.planeGame = { apollo, desk, space, sub, openBoat, lookOut, fireNext, act, watch, openSpace, get net() { return net; }, s, frame, input, resize, stop() { s.stop = true; } };
}

// Let the "building" message appear before the heavy work starts.
requestAnimationFrame(() => setTimeout(() => {
  try { boot(); } catch (e) { console.error(e); $('loading').textContent = 'This game needs WebGL 2. Try the newest Chrome, Edge or Firefox with hardware acceleration turned on.'; }
}, 30));
