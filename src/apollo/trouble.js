// Things that went wrong on real Apollo flights, and a few that the crews only trained for.
export const TROUBLE = {
  lightning: { n: 'Lightning', real: 'Apollo 12, 36 seconds after lift-off', t: 36.5, tell: 'Warning lights everywhere. The fuel cells are off and the displays show nonsense.', fix: 'Put SCE to AUX. Then reset the three fuel cells.' },
  engine: { n: 'One big engine stops', real: 'Trained for, never happened to a crew', t: [30, 110], tell: 'One of the five first stage lights is on.', fix: 'Stay calm. Four engines burn longer. Watch the speed.' },
  pair: { n: 'Two big engines stop', real: 'Trained for, never happened', t: [12, 28], tell: 'Two lights on, and the rocket is too heavy for three engines.', fix: 'With EDS AUTO on, the escape tower fires by itself. If not: ABORT.' },
  center2: { n: 'Second stage: centre engine stops early', real: 'Apollo 13, after 5 min 30 s', t: 330, tell: 'Light 5 comes on two minutes early.', fix: 'Nothing to do. The other four burn longer.' },
  pair2: { n: 'Second stage: two engines stop', real: 'Apollo 6, without a crew, after 6 min 52 s', t: 412, tell: 'Two lights on. The rocket is weaker and lopsided.', fix: 'Let the guidance work. If the second stage gets too weak, throw it off early with LV STAGE.' },
  tower: { n: 'The escape tower stays on', real: 'Trained for', t: 0, tell: 'After 3 min 17 s the tower should go. It does not.', fix: 'Throw both TOWER JETTISON switches again, then LES MOTOR FIRE.' },
  ring: { n: 'The ring between the stages stays on', real: 'Trained for. It really happened to the Skylab rocket in 1973', t: 0, tell: 'The S-II SEP light does not go out. The engines get too hot.', fix: 'You have about a minute. ABORT.' },
  platform: { n: 'The Saturn loses its sense of direction', real: 'Trained for since Apollo 11', t: [215, 420], tell: 'LV GUID lights up and the rocket starts to turn away.', fix: 'Switch LV GUIDANCE to CMC. Then fly by hand: keep the needles in the middle.' },
  restart: { n: 'The third stage does not start again', real: 'Apollo 6, without a crew', t: 0, tell: 'It is time to go to the Moon, and nothing happens.', fix: 'No Moon today. You are safe in orbit.' },
  runaway: { n: 'The engine does not stop', real: 'Trained for. The crew of Apollo 11 agreed on the second when they would step in', t: 0, tell: 'The speed passes the number on your card and the engine still burns.', fix: 'Stop it by hand at once: LV STAGE.' },
};
export const when = (id, seed) => { const t = TROUBLE[id].t; return Array.isArray(t) ? t[0] + (t[1] - t[0]) * ((seed * 0.61803) % 1) : t; };
export function trouble(f, dt) {
  const id = f.cfg.fail, F = (f.bad ||= { t: when(id, f.cfg.seed), did: 0 }), T = f.T, go = (n, fn) => { if (F.did < n) { F.did = n; fn(); f.trouble = id; } };
  if (id === 'lightning') { if (T >= F.t && !f.held) go(1, () => { f.power = false; f.noise = true; f.note('Lightning hits the rocket', 'bad'); }); if (T >= 52 && !f.held) go(2, () => { f.tumble = true; f.note('Second flash. The attitude ball tumbles', 'bad'); }); }
  else if (id === 'engine') { if (T >= F.t) go(1, () => { f.out.add(1 + Math.floor(f.cfg.seed * 7.3) % 4); f.guide.freeze = undefined; f.note('One engine out', 'bad'); }); }
  else if (id === 'pair') { if (T >= F.t) go(1, () => { f.out.add(1); f.out.add(2); f.note('Two engines out', 'bad'); }); if (F.did && f.eds && T > F.t + 0.8 && f.stage === 1) f.abort('two engines out'); }
  else if (id === 'center2') { if (T >= F.t && f.stage === 2) go(1, () => { f.cutC2 = true; f.out.add(10); f.note('Centre engine out too early', 'bad'); }); }
  else if (id === 'pair2') { if (T >= F.t && f.stage === 2) go(1, () => { f.out.add(12); f.out.add(13); f.note('Two engines out', 'bad'); }); }
  else if (id === 'tower') { f.stuckTower = !f.fireTower; if (f.on.les && f.stage === 2 && T > f.guide.sep + 38) go(1, () => f.note('The escape tower is still there', 'bad')); }
  else if (id === 'ring') { f.stuckRing = true; const s = T - (f.guide.sep || 1e9); if (s > 32) go(1, () => f.note('The ring did not come off', 'bad')); if (f.stage === 2 && s > 32) { f.hot = Math.min(1, (f.hot || 0) + dt / 62); if (f.hot >= 1 && !f.aborted) f.crash('THE SECOND STAGE EXPLODED'); } }
  else if (id === 'platform') { if (T >= F.t && f.stage > 1 && ['s2', 's3'].includes(f.phase)) go(1, () => { f.lost_ = true; f.note('The guidance of the Saturn has failed', 'bad'); }); }
  else if (id === 'restart') f.deadJ2 = 2; else if (id === 'runaway') f.runaway = f.phase === 'tli';
}
