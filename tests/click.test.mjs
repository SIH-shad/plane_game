// A click must find the switch that stands under the mouse
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SWITCHES } from '../src/apollo/panel.js';
const pen = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const sheet = () => { const c = { width: 300, height: 150, style: {}, addEventListener() {} }, p = pen(); p.canvas = c; c.getContext = () => p; return c; };
globalThis.document ??= { createElement: sheet, createElementNS: sheet };
test('every switch in the cabin can be found with the mouse, from the seat', async () => {
  const { Cabin } = await import('../src/apollo/cabin.js'), { Mission } = await import('../src/apollo/mission.js');
  const shared = new Proxy({}, { get: (t, k) => (t[k] ||= { value: null }) }), C = new Cabin(shared, new Mission({ quick: true, help: false })), eye = new THREE.PerspectiveCamera(70, 16 / 9, 0.03, 30);
  const E = new THREE.Euler(0, 0, 0, 'YXZ'); for (const s of SWITCHES) { const t = C.toward(s.id); eye.position.copy(C.eye); eye.quaternion.setFromEuler(E.set(t.pitch, -t.yaw, 0)); eye.updateMatrixWorld(); assert.equal(C.pick(0, 0, eye)?.id, s.id); }
});
test('clicks are measured from the eye inside the cabin, not from outside the ship', () => {
  const a = readFileSync(new URL('../src/apollo/apollo.js', import.meta.url), 'utf8'), b = readFileSync(new URL('../src/apollo/stage.js', import.meta.url), 'utf8'), calls = a.match(/cabin\.pick\([^;]*\);/g); assert.equal(calls.length, 2); for (const q of calls) assert.ok(q.includes('this.stage.inner'), q); assert.ok(b.includes('e.position.copy(this.seat)') && b.includes('gl.render(C.scene, e)'), 'and the cabin is drawn with the same eye');
});
