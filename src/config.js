// Where the shared world lives. If Render gives your server a different address, change it here,
// then run "npm run build" and push. Leave it empty ('') to switch online play off.
export const SERVER = 'https://plane-game-sih-shad.onrender.com';
// The same colours, lighter, so names are easy to read on dark
export const BRIGHT = (i) => `#${[1, 3, 5].map((k) => { const v = parseInt((COLORS[i] || COLORS[0]).slice(k, k + 2), 16); return Math.round(v + (255 - v) * 0.42).toString(16).padStart(2, '0'); }).join('')}`;
// Jacket colours to choose from
export const COLORS = ['#3f93a6', '#d8323a', '#f2b632', '#5b8a4a', '#7a5aa8', '#e2762c', '#e9e3ec', '#e0719e'];
