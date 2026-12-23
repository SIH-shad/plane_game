// A tiny 5x7 pixel font. Each letter is five columns, one bit per dot.
const F = {
  A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941', F: '7F09090901', G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F020C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '4649494931', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0708700807', Z: '6151494543',
  0: '3E4141413E', 1: '00427F4000', 2: '4261514946', 3: '2141454B31', 4: '1814127F10', 5: '2745454539', 6: '3C4A494930', 7: '0171090503', 8: '3649494936', 9: '064949291E',
  '.': '0060600000', ',': '0050300000', ':': '0036360000', '-': '0808080808', '+': '08083E0808', '/': '2010080402', '%': '2313086462', '!': '00005F0000', '?': '0201510906', '(': '001C224100', ')': '0041221C00', '>': '0041221408', '<': '0814224100', '=': '1414141414', "'": '0005030000', '*': '14083E0814',
};
const G = {}; for (const k in F) G[k] = [0, 2, 4, 6, 8].map((i) => parseInt(F[k].substr(i, 2), 16));

// Letters this font does not have, such as Bangla, are drawn with the computer's own font.
const other = /[^\x20-\x7e]/, face = (k) => `${8 * k + 2}px sans-serif`; let ruler;
export const textWidth = (s, k = 1) => { s = String(s); if (!other.test(s)) return s.length * 6 * k - k; ruler ||= document.createElement('canvas').getContext('2d'); ruler.font = face(k); return Math.ceil(ruler.measureText(s).width); };
export function text(c, s, x, y, colour, k = 1, align = 0, shadow = null) {
  if (other.test(s)) { c.font = face(k); c.textBaseline = 'alphabetic'; const w = textWidth(s, k); if (shadow) { c.fillStyle = shadow; c.fillText(s, x - w * align + 1, y + 7 * k + 1); } c.fillStyle = colour; c.fillText(s, x - w * align, y + 7 * k); return; }
  s = String(s).toUpperCase(); x = Math.round(x - textWidth(s, k) * align); y = Math.round(y);
  for (const [dx, col] of shadow ? [[k, shadow], [0, colour]] : [[0, colour]]) {
    c.fillStyle = col;
    for (let i = 0; i < s.length; i++) { const g = G[s[i]]; if (!g) continue;
      for (let a = 0; a < 5; a++) for (let b = 0; b < 7; b++) if (g[a] >> b & 1) c.fillRect(x + (i * 6 + a) * k + dx, y + b * k + dx, k, k); }
  }
}

// Straight pixel line without the soft edges a canvas normally adds.
export function line(c, x0, y0, x1, y1, colour, skip = 0) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0;
  if (dx - dy > 4000) return;
  c.fillStyle = colour;
  for (;;) { if (!skip || n % (skip * 2) < skip) c.fillRect(x0, y0, 1, 1); n++; if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
export function ring(c, cx, cy, r, colour) {
  c.fillStyle = colour; let x = Math.round(r), y = 0, e = 1 - x; cx = Math.round(cx); cy = Math.round(cy);
  while (x >= y) { for (const [a, b] of [[x, y], [y, x], [-x, y], [-y, x], [x, -y], [y, -x], [-x, -y], [-y, -x]]) c.fillRect(cx + a, cy + b, 1, 1); y++; if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; } }
}
export function disc(c, cx, cy, r, colour) { c.fillStyle = colour; cx = Math.round(cx); cy = Math.round(cy); for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y)); c.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
