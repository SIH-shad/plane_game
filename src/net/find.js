// Finds the shared world and wakes the server if it is asleep.
import { SERVER } from '../config.js';
import { PROTOCOL } from './wire.js';
export class Finder {
  constructor() { this.state = 'looking'; this.base = ''; this.players = 0; this.max = 20; this.look(); }
  async #ask(base, ms) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(`${base}/status`, { signal: c.signal, cache: 'no-store' }), j = await r.json(); return j.game === 'plane_game' ? j : null; } catch { return null; } finally { clearTimeout(t); } }
  async look() {
    const own = /^https?:$/.test(location.protocol) && !/\.(github\.io|claudeusercontent\.com|claude\.ai)$/.test(location.hostname) ? location.origin : '', end = Date.now() + 100e3; this.state = 'looking';
    if (own) { const j = await this.#ask(own, 5000); if (j) return this.#found(own, j); }
    if (!SERVER || window.claude || /claude/.test(location.hostname)) { // a preview page cannot reach the server
      this.state = 'off'; return; }
    for (let n = 0; Date.now() < end; n++) { if (own && n < 5) { const j = await this.#ask(own, 5000); if (j) return this.#found(own, j); } /* a slow computer can miss the first answer */ const j = await this.#ask(SERVER, 25000); if (j) return this.#found(SERVER, j); await new Promise((r) => setTimeout(r, 4000)); } this.state = 'off'; // still asleep after this long: there is no server there
  }
  #found(base, j) { this.base = base; this.players = j.players; this.max = j.max; this.state = j.v === PROTOCOL ? 'up' : 'old'; }
  get socket() { return `${this.base.replace(/^http/, 'ws')}/world`; }
}
