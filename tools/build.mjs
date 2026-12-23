// Lists where every vehicle starts, so the server can wake up quickly without building the world.
import { World } from '../src/sim/world.js'; import { Game } from '../src/sim/game.js'; import { parked } from '../src/sim/parked.js';
// Packs the whole game into one file, play.html, that opens with a double-click.
import { build } from 'esbuild'; import { readFile, writeFile } from 'node:fs/promises';
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'inline' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), html = await readFile('index.html', 'utf8');
const page = html.replace(/<!--bundle-->[\s\S]*<!--\/bundle-->/, () => `<script>${js}</script>`);
await writeFile('play.html', page); await writeFile('server/vehicles.json', JSON.stringify(parked(new Game(new World(7)))).replace(/\},/g, '},\n')); console.log(`play.html  ${(page.length / 1024).toFixed(0)} KB`);
