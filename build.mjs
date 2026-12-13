#!/usr/bin/env node
// Build a static HTML page from the PQ Bitcoin Directory YAML.
//
// Usage: node build.mjs [source] [outDir]
//   source  URL or local file path of directory.yaml (default: DIRECTORY_URL env, then GitHub raw URL)
//   outDir  output directory (default: dist)
//
// No dependencies; requires Node 18+ (global fetch).

import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, render, isValid, fingerprint, timestamp } from './render.mjs';

const DEFAULT_SOURCE =
  'https://raw.githubusercontent.com/optout21/pq-bitcoin-directory/refs/heads/main/directory.yaml';

const here = dirname(fileURLToPath(import.meta.url));
const source = process.argv[2] || process.env.DIRECTORY_URL || DEFAULT_SOURCE;
const outDir = process.argv[3] || join(here, 'dist');

const isUrl = src => /^https?:\/\//.test(src);

async function load(src) {
  if (isUrl(src)) {
    const r = await fetch(src);
    if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${src}`);
    return r.text();
  }
  return readFile(src, 'utf8');
}

const yaml = await load(source);
const root = parse(yaml);
if (!isValid(root)) throw new Error(`No categories found in ${source}`);

const template = await readFile(join(here, 'template.html'), 'utf8');
const html = template
  // The page re-checks the source when opened. Not for local files: the published
  // data would replace the local version being previewed.
  .replace('{{LIVE_URL}}', () => (isUrl(source) ? source.replace(/&/g, '&amp;').replace(/"/g, '&quot;') : ''))
  .replace('{{DATA_FINGERPRINT}}', () => fingerprint(yaml))
  .replace('<!--CONTENT-->', () => render(root, `built ${timestamp()}`));

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'index.html'), html);
for (const f of ['render.mjs', 'live.mjs', 'robots.txt', 'llms.txt']) await copyFile(join(here, f), join(outDir, f));
await writeFile(join(outDir, 'directory.yaml'), yaml); // raw data alongside, for reference
console.log(`Built ${join(outDir, 'index.html')} from ${source}`);
