// Small helpers for the screens made of HTML
export const $ = (tag, o = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) { if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (k in e && k !== 'list' && k !== 'role') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; };
export const svg = (tag, o, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in o) e.setAttribute(k, o[k]); e.append(...kids); return e; };
export const num = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-');
export const soft = (s) => { s = String(s).toLowerCase().replace(/\bgps\b/g, 'GPS'); return s[0]?.toUpperCase() + s.slice(1); }; // the flight log is written in capitals
export const height = (m) => (m < 1000 ? `${num(m)} m` : m < 1e5 ? `${num(m / 1000, 1)} km` : `${num(m / 1000)} km`);
export const span = (s) => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : m >= 10 ? `${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`; };
