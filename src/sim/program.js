// The rocket's flight program. One line, one job, done from top to bottom.
//   AT HEIGHT 1 KM   TURN 8
//   WHEN STAGE EMPTY DROP STAGE
// parse() turns the text into steps, or says exactly what is wrong and on which line.
const LEN = { KM: 1000, M: 1 }, TIME = { S: 1, SEC: 1, SECOND: 1, SECONDS: 1, MIN: 60, MINUTE: 60, MINUTES: 60, H: 3600, HOUR: 3600, HOURS: 3600 }, SAME = { ALTITUDE: 'HEIGHT', APOGEE: 'TOP', PERIGEE: 'BOTTOM', PROGRADE: 'FORWARD', RETROGRADE: 'BACK', BACKWARD: 'BACK', BOOSTER: 'BOOSTERS', ENGINES: 'ENGINE', FAIRING: 'NOSE', CIRCULAR: 'ROUND', DEGREES: 'DEG', DEGREE: 'DEG' }, WAYS = ['FORWARD', 'BACK', 'UP', 'DOWN'];
export const LIMIT = { lines: 60, chars: 2400 };

export function parse(text) {
  const steps = [], errors = []; const src = String(text ?? '').slice(0, LIMIT.chars).split(/\r?\n/).slice(0, LIMIT.lines);
  src.forEach((raw, n) => {
    const T = (raw.split(/#|\/\//)[0].toUpperCase().replace(/M\/S/g, ' MPS ').match(/-?\d[\d,]*\.?\d*|-?\.\d+|[A-Z%]+|[^\sA-Z\d]/g) || []).filter((t) => !['=', ':', ',', '%', 'THE', 'IS', 'TO', '.', '>', '<', 'THEN'].includes(t)).map((t) => SAME[t] || t); if (!T.length) return;
    let i = 0; const bad = (m) => { throw new Error(m); }, next = () => T[i++], peek = () => T[i], number = (what, lo, hi) => { const t = next(), v = Number(String(t ?? '').replace(/,/g, '')); if (t === undefined || Number.isNaN(v)) bad(`${what} NEEDS A NUMBER`); if (v < lo || v > hi) bad(`${what} MUST BE ${lo.toLocaleString('en')} TO ${hi.toLocaleString('en')}`); return v; }, unitOf = (map, what, need) => { const u = peek(); if (map[u]) { i++; return map[u]; } bad(`${what}: SAY ${need}`); };
    const metres = (what) => number(what, 0, 1e7) * unitOf(LEN, what, 'KM OR M'), seconds = (what) => number(what, 0, 1e6) * unitOf(TIME, what, 'S, MIN OR H'), speed = (what) => { const v = number(what, 0, 12000); if (peek() !== 'MPS') bad(`${what}: SAY M/S`); i++; return v; };
    try {
      const o = { line: n + 1, text: raw.trim(), when: null, act: null }; let w = peek();
      if (w === 'AT') { i++; w = peek(); if (w === 'HEIGHT') { i++; o.when = { k: 'height', v: metres('HEIGHT') }; } else if (w === 'TOP' || w === 'BOTTOM') { i++; o.when = { k: w === 'TOP' ? 'attop' : 'atbottom' }; } else if (/^\d/.test(w || '')) o.when = { k: 'time', v: seconds('AT') }; else bad('AFTER "AT" WRITE HEIGHT, TOP, BOTTOM OR A TIME'); }
      else if (w === 'WAIT') { i++; o.when = { k: 'wait', v: seconds('WAIT') }; }
      else if (w === 'WHEN') { i++; w = next(); if (w === 'HEIGHT') o.when = { k: 'height', v: metres('HEIGHT') }; else if (w === 'TOP' || w === 'BOTTOM') o.when = { k: w === 'TOP' ? 'top' : 'bottom', v: metres(w) }; else if (w === 'SPEED') o.when = { k: 'speed', v: speed('SPEED') }; else if (w === 'FUEL') { o.when = { k: 'fuel', v: number('FUEL', 0, 100) / 100 }; } else if (w === 'BOOSTERS' || w === 'STAGE') { if (next() !== 'EMPTY') bad(`WRITE: WHEN ${w} EMPTY`); o.when = { k: w === 'STAGE' ? 'stage' : 'boosters' }; } else if (w === 'HOME') { o.when = { k: 'home', v: number('HOME', 0, 360) }; if (peek() === 'DEG') i++; if (peek() === 'AHEAD') i++; } else bad('AFTER "WHEN" WRITE HEIGHT, TOP, BOTTOM, SPEED, FUEL, STAGE, BOOSTERS OR HOME'); }
      const a = next();
      if (a === undefined) { if (o.when.k !== 'wait') bad('SAY WHAT TO DO AFTER THIS'); o.act = { k: 'nothing' }; }
      else if (a === 'ENGINE') { if (peek() === 'OFF') { i++; o.act = { k: 'engine', v: 0 }; } else if (peek() === 'ON') { i++; o.act = { k: 'engine', v: 1 }; } else { const v = number('ENGINE', 0, 100); if (v && v < 40) bad('ENGINES WORK FROM 40 TO 100, OR 0 FOR OFF'); o.act = { k: 'engine', v: v / 100 }; } }
      else if (a === 'TURN') { o.act = { k: 'turn', v: number('TURN', 0, 180) }; if (peek() === 'DEG') i++; } else if (a === 'HEADING') { o.act = { k: 'heading', v: number('HEADING', 0, 360) }; if (peek() === 'DEG') i++; }
      else if (a === 'FOLLOW') o.act = { k: 'follow' }; else if (a === 'POINT') { const d = next(); if (!WAYS.includes(d)) bad('POINT NEEDS FORWARD, BACK, UP OR DOWN'); o.act = { k: 'point', v: d }; }
      else if (a === 'DROP') { const d = next(); if (!['BOOSTERS', 'STAGE', 'NOSE'].includes(d)) bad('YOU CAN DROP BOOSTERS, STAGE OR NOSE'); o.act = { k: 'drop', v: d }; } else if (a === 'RELEASE') { if (peek() === 'SATELLITE') i++; o.act = { k: 'release' }; }
      else if (a === 'BURN') { const d = next(); if (WAYS.includes(d)) o.act = { k: 'burn', way: d, dv: speed('BURN') }; else if (d === 'UNTIL') { const q = next(); if (q === 'ROUND') { o.act = { k: 'round', h: null }; if (peek() === 'AT') { i++; if (peek() === 'HEIGHT') i++; o.act.h = metres('ROUND AT'); } } else if (q === 'TOP' || q === 'BOTTOM') o.act = { k: 'shape', which: q, v: metres(q) }; else bad('BURN UNTIL ROUND, TOP OR BOTTOM'); } else bad('BURN NEEDS FORWARD, BACK, UP, DOWN OR UNTIL'); }
      else bad(`I DO NOT KNOW "${a.slice(0, 14)}"`);
      if (i < T.length) bad(`I DO NOT UNDERSTAND "${T.slice(i).join(' ').slice(0, 20)}"`); steps.push(o);
    } catch (e) { errors.push({ line: n + 1, why: e.message }); }
  });
  return { steps, errors };
}
