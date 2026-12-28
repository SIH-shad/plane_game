import test from 'node:test'; import assert from 'node:assert/strict'; import { Tuner } from '../src/render/tune.js';
// A pretend computer: how long one picture takes at each level. The screen shows a picture at most 60 times a second.
const run = (t, cost, sec, hz = 60, seen = []) => { for (let x = 0; x < sec;) { const dt = Math.max(1 / hz, cost(t.level)); x += dt; if (t.frame(dt)) seen.push(t.level); } return seen; };
const S = [1, 0.8, 0.65, 0.48, 0.33, 0.25];
test('a strong computer climbs to the best picture and stays', () => { const t = new Tuner(6); run(t, (l) => 0.010 * S[l], 40); assert.equal(t.level, 0); });
test('the 24.3 ms computer ends up smooth, not stuck on the heaviest picture', () => { const t = new Tuner(6, 0); const seen = run(t, (l) => 0.0243 * S[l], 60); assert.ok(0.0243 * S[t.level] < 1 / 55, `level ${t.level}`); assert.ok(seen.length < 6, seen.join()); });
test('a weak computer gets there within ten seconds', () => { const t = new Tuner(6); run(t, (l) => 0.045 * S[l], 10); assert.ok(0.045 * S[t.level] < 1 / 55); });
test('a page held at 30 a second goes back to a good picture and stops trying', () => { const t = new Tuner(6); run(t, () => 1 / 30, 30, 30); assert.equal(t.level, 2); assert.equal(run(t, () => 1 / 30, 30, 30).length, 0); });
test('one hitch changes nothing, and it does not go up and down all the time', () => { const t = new Tuner(6, 1); t.frame(0.25); t.frame(5); assert.equal(t.level, 1); const seen = run(t, (l) => (l < 2 ? 0.021 : 0.014), 80); assert.ok(seen.length <= 4, seen.join()); assert.equal(t.level, 2); });
