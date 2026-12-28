// Picks the nicest picture that still runs smoothly. It only looks at how long frames take.
//  - too slow for about a second: one step simpler
//  - smooth for a while: try one step nicer, and remember if that was too much
//  - if even the simplest picture is no faster, the graphics card is not to blame (some laptops hold every page
//    at 30 pictures a second to save power), so go back to a good one and stay there
export const SLOW = 0.0186, START = 2;
export class Tuner {
  constructor(levels, start = START) { this.n = levels; this.level = Math.min(levels - 1, Math.max(0, start)); this.roof = 0; this.good = 0; this.first = 0; this.fps = 60; this.#reset(0.8); }
  #reset(wait) { this.wait = wait; this.sum = 0; this.k = 0; }
  // Returns true when the level changed
  frame(dt) {
    if (!(dt > 0) || dt > 0.3) { this.#reset(0.3); return false; } // the page was hidden, or something was loading
    this.fps += (1 / dt - this.fps) * 0.04; if (this.wait > 0) { this.wait -= dt; return false; } this.sum += dt; this.k++; if (this.sum < 1) return false;
    const ms = this.sum / this.k; this.#reset(0); if (this.held) return false;
    if (ms > SLOW) { this.good = 0; this.bad = (this.bad || 0) + 1; if (ms < 0.0215 && this.bad < 2) return false; /* a short dip is no reason to change */ this.bad = 0; this.first ||= ms;
      if (this.level < this.n - 1) { this.level++; this.roof = Math.max(this.roof, this.level); this.#reset(0.8); return true; }
      if (ms > this.first * 0.9) { this.held = true; this.level = Math.min(START, this.n - 1); return true; } return false; }
    this.bad = 0; this.first = 0; this.good += 1; if (this.level > this.roof && this.good >= 5) { this.level--; this.good = 0; this.#reset(0.8); return true; }
    if (this.good >= 90 && this.roof > 0) { this.roof--; this.good = 0; } return false; // a quieter place, or the computer cooled down: allow one more try
  }
}
