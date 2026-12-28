// The language of the booster's flight computer: a small Python. The text is turned into plain functions that can
// only do sums and call the commands we hand them, so a friend's program can never harm your computer.
export const ROOM = { chars: 12000, lines: 260, ops: 6000 };
class Oops extends Error { constructor(line, why) { super(why); this.line = line; } }
const KEYS = new Set(['if', 'elif', 'else', 'while', 'for', 'in', 'def', 'return', 'pass', 'break', 'continue', 'and', 'or', 'not', 'True', 'False', 'global', 'None']);
const RAD = Math.PI / 180, isN = (v) => typeof v === 'number' || typeof v === 'boolean', name = (v) => (Array.isArray(v) ? 'a list' : typeof v === 'string' ? 'text' : v === undefined ? 'nothing' : 'a number');
// Functions every program can use. Angles are in degrees.
const MATH = {
  abs: Math.abs, sqrt: (x) => { if (x < 0) throw new Error('square root of a number below zero'); return Math.sqrt(x); }, sin: (a) => Math.sin(a * RAD), cos: (a) => Math.cos(a * RAD), tan: (a) => Math.tan(a * RAD), atan2: (y, x) => Math.atan2(y, x) / RAD, atan: (x) => Math.atan(x) / RAD, asin: (x) => Math.asin(Math.min(1, Math.max(-1, x))) / RAD, acos: (x) => Math.acos(Math.min(1, Math.max(-1, x))) / RAD,
  sign: Math.sign, floor: Math.floor, int: Math.trunc, exp: Math.exp, log: (x) => { if (x <= 0) throw new Error('log of zero or less'); return Math.log(x); }, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), hypot: (a, b) => Math.sqrt(a * a + b * b),
};
const FREE = { min: (...a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a)), max: (...a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a)), round: (x, d = 0) => { const k = 10 ** Math.min(6, Math.max(0, d)); return Math.round(x * k) / k; }, len: (l) => { if (l?.length === undefined) throw new Error('len needs a list'); return l.length; } };
const ARGS = { atan2: 2, clamp: 3, hypot: 2 };
export const WORDS = [...Object.keys(MATH), ...Object.keys(FREE), 'range'];

function cut(src) { // text to lines of tokens
  const out = [], re = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)|([A-Za-z_]\w*)|("[^"]*"|'[^']*')|(\*\*=?|\/\/=?|[<>=!]=|[-+*/%]=|[-+*/%<>=()[\]:,.;]))/y;
  src.split(/\r?\n/).slice(0, ROOM.lines).forEach((raw, i) => {
    const line = i + 1, ind = /^ */.exec(raw.replace(/\t/g, '    '))[0].length, text = raw.replace(/\t/g, '    '), T = []; let k = ind;
    while (k < text.length) { if (/^\s*(#|$)/.test(text.slice(k))) break; re.lastIndex = k; const m = re.exec(text); if (!m) throw new Oops(line, `I do not understand "${text.slice(k).trim()[0]}"`); k = re.lastIndex; T.push(m[1] !== undefined ? { t: 'n', v: Number(m[1]) } : m[2] !== undefined ? { t: KEYS.has(m[2]) ? 'k' : 'w', v: m[2] } : m[3] !== undefined ? { t: 's', v: m[3].slice(1, -1).slice(0, 60) } : { t: 'o', v: m[4] }); }
    if (T.length) out.push({ line, ind, T });
  }); return out;
}
const close = (w, L) => { let best = null, bd = 3; for (const q of L) { const n = q.length, m = w.length; if (Math.abs(n - m) > 2) continue; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (w[i - 1].toLowerCase() === q[j - 1].toLowerCase() ? 0 : 1)); p = c; } if (p[n] < bd) { bd = p[n]; best = q; } } return best; };

// compile(text, { reads: [names], calls: { name: [least, most] } }) -> { errors, make(host) }
export function compile(src, { reads, calls }) {
  src = String(src ?? '').slice(0, ROOM.chars); const errors = [], used = new Set(); let L; try { L = cut(src); } catch (e) { return { errors: [{ line: e.line || 1, why: e.message }] }; }
  const defs = new Map(), names = new Map(), R = new Set(reads); // names: variables of the program, each with a slot
  for (const l of L) { const T = l.T; if (T[0].v === 'def' && T[1]?.t === 'w') defs.set(T[1].v, { line: l.line, args: [] }); if (T[0].t === 'w' && T[1]?.t === 'o' && /^([-+*%]|\/\/?|\*\*)?=$/.test(T[1].v) && !names.has(T[0].v)) names.set(T[0].v, names.size); if (T[0].v === 'for' && T[1]?.t === 'w' && !names.has(T[1].v)) names.set(T[1].v, names.size); }
  let at = 0, T, p, line, fn = null, loops = 0; const bad = (why, l = line) => { throw new Oops(l, why); };
  const peek = (v) => T[p]?.v === v && T[p].t !== 's', eat = (v) => { if (peek(v)) { p++; return true; } return false; }, need = (v, why) => { if (!eat(v)) bad(why || `"${v}" is missing here`); };
  // ---- sums ----
  const expr = () => { const a = or_(); if (eat('if')) { const c = or_(); need('else'); const b = expr(); return (f) => (c(f) ? a(f) : b(f)); } return a; };
  const or_ = () => { let a = and_(); while (eat('or')) { const l = a, r = and_(); a = (f) => l(f) || r(f); } return a; }, and_ = () => { let a = not_(); while (eat('and')) { const l = a, r = not_(); a = (f) => l(f) && r(f); } return a; }, not_ = () => { if (eat('not')) { const a = not_(); return (f) => !a(f); } return cmp(); };
  const CMP = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '==': (a, b) => a === b, '!=': (a, b) => a !== b };
  const cmp = () => { const a = sum(), more = []; while (T[p]?.t === 'o' && CMP[T[p].v]) { const op = T[p++].v; more.push([CMP[op], sum()]); } if (peek('=')) bad('use == to compare, = is for giving a value'); if (!more.length) return a; if (more.length === 1) { const [c, b] = more[0]; return (f) => c(a(f), b(f)); } return (f) => { let x = a(f); for (const [c, b] of more) { const y = b(f); if (!c(x, y)) return false; x = y; } return true; }; };
  const two = (l, r, op, ln) => { const go = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => { if (!b) throw new Oops(ln, 'divided by zero'); return a / b; }, '//': (a, b) => { if (!b) throw new Oops(ln, 'divided by zero'); return Math.floor(a / b); }, '%': (a, b) => { if (!b) throw new Oops(ln, 'divided by zero'); return a - b * Math.floor(a / b); }, '**': (a, b) => Math.pow(a, b) }[op];
    return (f) => { const a = l(f), b = r(f); if (typeof a === 'number' && typeof b === 'number') return go(a, b); if (isN(a) && isN(b)) return go(+a, +b); if (op === '+' && typeof a === 'string' && typeof b === 'string') return (a + b).slice(0, 60); if (op === '*' && Array.isArray(a) && isN(b)) { const n = a.length * Math.max(0, Math.floor(b)); if (n > 64) throw new Oops(ln, 'a list can have 64 places at most'); const o = []; for (let i = 0; i < n; i++) o.push(a[i % a.length]); return o; } throw new Oops(ln, `cannot use ${op} with ${name(a)} and ${name(b)}`); }; };
  const sum = () => { let a = mul(); while (peek('+') || peek('-')) { const op = T[p++].v; a = two(a, mul(), op, line); } return a; }, mul = () => { let a = una(); while (peek('*') || peek('/') || peek('%') || peek('//')) { const op = T[p++].v; a = two(a, una(), op, line); } return a; };
  const una = () => { const ln = line; if (eat('-')) { const a = una(); return (f) => { const v = a(f); if (!isN(v)) throw new Oops(ln, `cannot put a minus before ${name(v)}`); return -v; }; } if (eat('+')) return una(); const a = item(); if (eat('**')) return two(a, una(), '**', line); return a; };
  const list = (end) => { const a = []; while (!eat(end)) { a.push(expr()); if (!eat(',') && !peek(end)) bad(`"${end}" is missing here`); } return a; };
  const item = () => {
    const q = T[p++], ln = line; if (!q) bad('the line stops too early'); let a;
    if (q.t === 'n' || q.t === 's') { const v = q.v; a = () => v; } else if (q.v === 'True' || q.v === 'False') { const v = q.v === 'True'; a = () => v; } else if (q.v === '(' && q.t === 'o') { a = expr(); need(')'); } else if (q.v === '[' && q.t === 'o') { const E = list(']'); if (E.length > 64) bad('a list can have 64 places at most'); a = (f) => E.map((e) => e(f)); }
    else if (q.t === 'w') a = peek('(') ? (p++, call(q.v, list(')'))) : read(q.v); else bad(`"${q.v}" cannot stand here`);
    while (eat('[')) { const l = a, i = expr(); need(']'); a = (f) => { const o = l(f), k = i(f); if (!Array.isArray(o)) throw new Oops(ln, `${name(o)} has no places`); const n = k < 0 ? o.length + k : k; if (!(n in o)) throw new Oops(ln, `the list has no place ${k}`); return o[n]; }; } if (peek('.')) bad('dots like a.b do not exist here'); return a;
  };
  const read = (w) => { const i = fn?.args.indexOf(w) ?? -1; if (i >= 0) return (f) => f[i]; if (names.has(w)) { const s = names.get(w), ln = line; return () => { const v = M.vars[s]; if (v === undefined) throw new Oops(ln, `${w} has no value yet`); return v; }; } if (R.has(w)) { used.add(w); return () => M.host.read[w]; } if (defs.has(w) || w in calls || WORDS.includes(w)) bad(`${w} needs brackets: ${w}(...)`); const c = close(w, [...reads, ...names.keys(), ...(fn?.args || [])]); return bad(`I do not know "${w}"${c ? `. Did you mean ${c}?` : ''}`); };
  const call = (w, A) => {
    const ln = line, n = A.length, count = (a, b) => { if (n < a || n > b) bad(`${w} needs ${a === b ? a : `${a} to ${b}`} ${b === 1 ? 'value' : 'values'}, not ${n}`); }; if (w === 'range') bad('range only works in: for i in range(...)');
    if (defs.has(w)) { const d = defs.get(w); checks.push(() => { if (d.args.length !== n) throw new Oops(ln, `${w} needs ${d.args.length} ${d.args.length === 1 ? 'value' : 'values'}, not ${n}`); }); return (f) => { if (++M.deep > 24) { M.deep = 0; throw new Oops(ln, `${w} calls itself too often`); } M.tick(ln); const v = d.body(A.map((a) => a(f))); M.deep--; return v?.[0] === RET ? v[1] : undefined; }; }
    if (w in calls) { count(...calls[w]); used.add(w); return (f) => { const v = A.map((a) => a(f)); if (w !== 'say' && w !== 'show') for (const x of v) if (!isN(x)) throw new Oops(ln, `${w} needs numbers`); try { return M.host.call[w](...v); } catch (e) { throw new Oops(ln, e.message); } }; }
    const m = MATH[w]; if (m) { count(ARGS[w] || 1, ARGS[w] || 1); return (f) => { const v = A.map((a) => { const x = a(f); if (!isN(x)) throw new Oops(ln, `${w} needs numbers`); return +x; }); try { return m(...v); } catch (e) { throw new Oops(ln, e.message); } }; }
    if (FREE[w]) { count(1, w === 'len' ? 1 : w === 'round' ? 2 : 16); return (f) => { try { return FREE[w](...A.map((a) => a(f))); } catch (e) { throw new Oops(ln, e.message); } }; }
    const c = close(w, [...defs.keys(), ...Object.keys(calls), ...WORDS]); return bad(`I do not know ${w}()${c ? `. Did you mean ${c}()?` : ''}`);
  };
  // ---- lines ----
  const RET = Symbol('return'), BRK = [Symbol('break')], CNT = [Symbol('next')], M = { vars: [], host: null, ops: 0, deep: 0, tick(l) { if (++M.ops > ROOM.ops) throw new Oops(l, 'too much work for one moment. Is a loop never ending?'); } }, checks = [];
  const run = (S) => (f) => { for (let i = 0; i < S.length; i++) { const r = S[i](f); if (r) return r; } return undefined; };
  const done = () => { if (T[p]) bad(T[p].v === ';' ? 'one thing per line, please' : `I do not understand "${T[p].v}" here`); };
  const block = (ind) => { // the lines further to the right belong together
    if (eat(':')) { if (T[p]) { const s = simple(); done(); return s; } } else bad('put : at the end of this line'); const from = line; if (!L[at] || L[at].ind <= ind) bad('the next line must start further to the right', from); return run(lines(L[at].ind));
  };
  const lines = (ind) => { const S = []; while (at < L.length && L[at].ind >= ind) { const l = L[at]; if (l.ind > ind) throw new Oops(l.line, 'this line starts too far to the right'); try { S.push(statement(l)); } catch (e) { errors.push({ line: e.line || l.line, why: e instanceof Oops ? e.message : 'this is too complicated' }); if (L[at] === l) at++; const deeper = l.ind; while (at < L.length && L[at].ind > deeper) at++; } } return S; };
  const statement = (l) => {
    at++; ({ T, line } = l); p = 0; const ln = line, w = T[0].v, k = T[0].t === 'k';
    if (k && w === 'if') { p++; const C = [[expr(), block(l.ind)]]; let other = null; while (at < L.length && L[at].ind === l.ind && L[at].T[0].t === 'k' && (L[at].T[0].v === 'elif' || L[at].T[0].v === 'else')) { const q = L[at++]; ({ T, line } = q); p = 1; if (q.T[0].v === 'elif') C.push([expr(), block(l.ind)]); else { other = block(l.ind); break; } } return (f) => { M.tick(ln); for (const [c, b] of C) if (c(f)) return b(f); return other?.(f); }; }
    if (k && (w === 'elif' || w === 'else')) bad(`${w} needs an if above it`);
    if (k && w === 'while') { p++; const c = expr(); loops++; const b = block(l.ind); loops--; return (f) => { while (c(f)) { M.tick(ln); const r = b(f); if (r === BRK) break; if (r && r !== CNT) return r; } return undefined; }; }
    if (k && w === 'for') { p++; const v = T[p++]?.v, fnv = fn?.args.indexOf(v) ?? -1, s = names.get(v); need('in', 'write: for i in range(8):'); let from, A; if (peek('range') && T[p + 1]?.v === '(') { p += 2; A = list(')'); if (!A.length || A.length > 3) bad('range needs 1 to 3 values'); } else from = expr(); loops++; const b = block(l.ind); loops--;
      return (f) => { let Q; if (A) { const q = A.map((a) => a(f)), a = q.length > 1 ? q[0] : 0, e = q.length > 1 ? q[1] : q[0], d = q[2] ?? 1; if (!d || ![a, e, d].every(isN)) throw new Oops(ln, 'range needs numbers'); Q = { a, e, d }; } else { Q = from(f); if (!Array.isArray(Q)) throw new Oops(ln, 'for needs range(...) or a list'); } const step = (x) => { M.tick(ln); if (fnv >= 0) f[fnv] = x; else M.vars[s] = x; return b(f); }; if (A) { for (let x = Q.a; Q.d > 0 ? x < Q.e : x > Q.e; x += Q.d) { const r = step(x); if (r === BRK) break; if (r && r !== CNT) return r; } } else for (const x of Q.slice()) { const r = step(x); if (r === BRK) break; if (r && r !== CNT) return r; } return undefined; }; }
    if (k && w === 'def') { if (l.ind || fn) bad('def must start at the very left'); p++; const n = T[p++]?.v, d = defs.get(n); if (!d) bad('def needs a name'); if (n in calls || R.has(n) || WORDS.includes(n)) bad(`${n} is already the name of something`); need('('); while (!eat(')')) { const q = T[p++]; if (q?.t !== 'w') bad('def needs names between the brackets'); d.args.push(q.v); if (!eat(',') && !peek(')')) bad('")" is missing here'); } fn = d; try { d.body = block(l.ind); } finally { fn = null; } return () => undefined; }
    const s = simple(); done(); return s;
  };
  const simple = () => {
    const ln = line, q = T[p]; if (q.t === 'k') { if (q.v === 'pass') { p++; return () => undefined; } if (q.v === 'global') { p = T.length; return () => undefined; } if (q.v === 'return') { if (!fn) bad('return only works inside def'); p++; const e = T[p] ? expr() : () => undefined; return (f) => [RET, e(f)]; } if (q.v === 'break' || q.v === 'continue') { if (!loops) bad(`${q.v} only works inside a loop`); p++; const v = q.v === 'break' ? BRK : CNT; return () => v; } }
    const eq = T.findIndex((t, i) => i > p && t.t === 'o' && /^([-+*%]|\/\/?|\*\*)?=$/.test(t.v)); if (q.t === 'w' && eq > 0 && (eq === p + 1 || T[p + 1].v === '[')) { const w = q.v, op = T[eq].v.slice(0, -1); if (R.has(w)) bad(`${w} is a measurement. You can read it, not change it`); if (w in calls || defs.has(w)) bad(`${w} is a command. Write ${w}(...)`); if (WORDS.includes(w)) bad(`${w} is already the name of something`); const ai = fn?.args.indexOf(w) ?? -1, sl = names.get(w);
      if (eq > p + 1) { p++; const old = read(w); need('['); const i = expr(); need(']'); if (p !== eq) bad('I do not understand this line'); p++; const e = expr(), n = op ? two((f) => f.o, (f) => f.n, op, ln) : null; return (f) => { M.tick(ln); const o = old(f); let k = i(f); if (!Array.isArray(o)) throw new Oops(ln, `${w} is not a list`); if (k < 0) k += o.length; if (!(k in o)) throw new Oops(ln, `the list has no place ${k}`); const v = e(f); o[k] = n ? n({ o: o[k], n: v }) : v; }; }
      p = eq + 1; if (!T[p]) bad('a value is missing after ='); let e = expr(); if (op) { const was = read(w); e = two(was, e, op, ln); } return ai >= 0 ? (f) => { M.tick(ln); f[ai] = e(f); } : (f) => { M.tick(ln); const v = e(f); if (v === undefined) throw new Oops(ln, 'this gives no value'); M.vars[sl] = v; }; }
    const e = expr(); return (f) => { M.tick(ln); e(f); };
  };
  let main; try { main = run(lines(L[0]?.ind || 0)); for (const c of checks) try { c(); } catch (e) { errors.push({ line: e.line, why: e.message }); } if (!errors.length && !defs.has('loop')) errors.push({ line: Math.max(1, src.split('\n').length), why: 'write "def loop():" for the part that runs all the time' }); else if (defs.get('loop')?.args.length) errors.push({ line: defs.get('loop').line, why: 'loop() takes no values' }); } catch (e) { errors.push({ line: e.line || line || 1, why: e instanceof Oops ? e.message : 'this is too complicated' }); }
  errors.sort((a, b) => a.line - b.line); if (errors.length) return { errors };
  // host: { read: {}, call: {} }. start() runs the top once, tick() runs loop() once. Both give back an error or null.
  const safe = (g) => { M.ops = 0; M.deep = 0; try { g(); return null; } catch (e) { return { line: e.line || 0, why: e instanceof Oops ? e.message : 'something went wrong' }; } };
  return { errors, used, make(host) { M.host = host; M.vars = new Array(names.size).fill(undefined); const vars = M.vars, body = defs.get('loop').body, on = (g) => { M.host = host; M.vars = vars; return safe(g); }; return { start: () => on(() => main([])), tick: () => on(() => body([])), value: (w) => vars[names.get(w)] }; } };
}
