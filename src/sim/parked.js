// Where all shared vehicles stand when the world is new
const r = (n, k = 3) => +n.toFixed(k);
export function parked(game) {
  const still = { x: 0, y: 0, yaw: 0, throttle: 0, run: false, jump: false, brake: false, boost: false };
  return game.vehicles.filter((v) => !v.temp).map((v) => {
    if (v.spec.land) for (let i = 0; i < 120; i++) v.step(1 / 60, still, game.solids); // let the cars settle on their wheels
    const h = v.heading / 2, q = v.spec.land ? v.quat : { x: 0, y: -Math.sin(h), z: 0, w: Math.cos(h) }; return { kind: v.kind, x: r(v.pos.x), y: r(v.spec.sub ? -3.2 : v.spec.sea ? 0 : v.pos.y), z: r(v.pos.z), q: [q.x, q.y, q.z, q.w].map((n) => r(n, 5)) };
  });
}
export function sites(game) { const P = game.world.places; return { forts: P.forts.map((f) => ({ x: r(f.x), z: r(f.z) })), targets: P.targets.map((t) => ({ x: r(t.x), z: r(t.z), ...(t.fort === undefined ? {} : { fort: t.fort }) })).concat(game.war.targets.filter((t) => t.mover).map((t) => ({ x: 0, z: 0, mover: true }))) }; }
