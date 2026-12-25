// Writing and simple shapes on top of the picture. All sizes are in layout units: one unit is a few real pixels.
const other = /[^\x20-\x7e]/, FACE = '"Segoe UI",Roboto,"Helvetica Neue","Noto Sans","Noto Sans Bengali",Arial,sans-serif'; let ruler; const known = new Map();
const face = (k, s) => `${other.test(s) ? 600 : 700} ${other.test(s) ? 8 * k + 1 : 8.9 * k}px ${FACE}`;
// Capitals are 6.4 units high. Lines never get wider than six units a letter, so nothing overlaps.
const measure = (s) => { let w = known.get(s); if (w === undefined) { ruler ||= document.createElement('canvas').getContext('2d'); ruler.font = face(10, s); w = ruler.measureText(s).width / 10; if (known.size > 4000) known.clear(); known.set(s, w); } return w; };
const cased = (s) => (other.test(s) ? s : s.toUpperCase());
export const textWidth = (s, k = 1) => { s = cased(String(s)); const w = measure(s) * k; return other.test(s) ? w : Math.min(w, s.length * 6 * k); };
export function text(c, s, x, y, colour, k = 1, align = 0, shadow = null) {
  s = cased(String(s)); if (!s) return; const w = textWidth(s, k), px = x - w * align, py = y + 6.75 * k; c.font = face(k, s); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  if (shadow) { c.fillStyle = 'rgba(20,14,30,.34)'; for (const [a, b] of [[0, 0.9], [0.5, 0.5], [-0.5, 0.5]]) c.fillText(s, px + a * k * 0.8, py + b * k * 0.8, w); c.fillStyle = shadow; c.globalAlpha = 0.55; c.fillText(s, px + 0.35, py + 0.55, w); c.globalAlpha = 1; }
  c.fillStyle = colour; c.fillText(s, px, py, w);
}
// skip: length of the dashes, 0 for a full line
export function line(c, x0, y0, x1, y1, colour, skip = 0) { c.strokeStyle = colour; c.lineWidth = 0.85; c.lineCap = skip ? 'butt' : 'round'; if (skip) c.setLineDash([skip, skip]); c.beginPath(); c.moveTo(x0 + 0.5, y0 + 0.5); c.lineTo(x1 + 0.5, y1 + 0.5); c.stroke(); if (skip) c.setLineDash([]); }
export function ring(c, cx, cy, r, colour) { c.strokeStyle = colour; c.lineWidth = 1; c.beginPath(); c.arc(cx + 0.5, cy + 0.5, Math.max(0.5, r), 0, 6.2832); c.stroke(); }
export function disc(c, cx, cy, r, colour) { c.fillStyle = colour; c.beginPath(); c.arc(cx + 0.5, cy + 0.5, r + 0.4, 0, 6.2832); c.fill(); }
export function panel(c, x, y, w, h, colour, r = 3) { c.fillStyle = colour; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)) : c.rect(x, y, w, h); c.fill(); }
