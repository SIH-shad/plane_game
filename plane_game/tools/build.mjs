// Packs the whole game into one file, play.html, that opens with a double-click.
import { build } from 'esbuild'; import { readFile, writeFile } from 'node:fs/promises';
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'inline' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), html = await readFile('index.html', 'utf8');
const page = html.replace(/<!--bundle-->[\s\S]*<!--\/bundle-->/, () => `<script>${js}</script>`);
await writeFile('play.html', page); console.log(`play.html  ${(page.length / 1024).toFixed(0)} KB`);
