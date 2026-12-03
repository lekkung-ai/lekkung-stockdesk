#!/usr/bin/env node
// Size of every server function after `next build`, from .next/server/**/*.nft.json.
// Vercel rejects a function over 250 MB (uncompressed), and then the whole deploy fails
// (2026-12-01: /stock/[ticker] = 250.96 MB, the site stayed on an old build for days).
//
//   npm run check:fn-size              table of functions > 20 MB, warn > 150 MB, fail > 200 MB
//   npm run check:fn-size -- --all     every function
//   npm run check:fn-size -- --json    machine-readable
//
// Size = the entry file + every file its trace lists (same set Vercel copies into the function).
// Run it after `next build`, before pushing any change that reads files at request time.
import fs from 'node:fs';
import path from 'node:path';

const WARN_MB = 150;
const FAIL_MB = 200;
const SHOW_MB = 20;

const root = process.cwd();
const serverDir = path.join(root, '.next', 'server');
const args = new Set(process.argv.slice(2));

if (!fs.existsSync(serverDir)) {
  console.error('check:fn-size: .next/server not found - run `next build` first');
  process.exit(2);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.nft.json')) out.push(p);
  }
  return out;
}

const sizeCache = new Map();
function fileSize(p) {
  let s = sizeCache.get(p);
  if (s === undefined) {
    try {
      const st = fs.statSync(p);
      s = st.isFile() ? st.size : 0;
    } catch {
      s = 0;
    }
    sizeCache.set(p, s);
  }
  return s;
}

const rows = [];
for (const nft of walk(serverDir)) {
  const rel = path.relative(serverDir, nft).split(path.sep).join('/');
  // only app/pages entries are functions (skip chunk-level traces, e.g. middleware handled the same way)
  if (!/^(app|pages)\//.test(rel) && !/^middleware/.test(rel)) continue;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(nft, 'utf-8'));
  } catch {
    continue;
  }
  const dir = path.dirname(nft);
  const entry = nft.slice(0, -'.nft.json'.length);
  const files = new Set([path.resolve(entry), ...(data.files ?? []).map(f => path.resolve(dir, f))]);
  let bytes = 0;
  let historyBytes = 0;
  for (const f of files) {
    const s = fileSize(f);
    bytes += s;
    const r = path.relative(root, f).split(path.sep).join('/');
    if (r.startsWith('data/history/') || r.startsWith('public/data/history/')) historyBytes += s;
  }
  const route = '/' + rel.replace(/^(app|pages)\//, '').replace(/\/?(page|route)?\.js\.nft\.json$/, '').replace(/\.js\.nft\.json$/, '');
  rows.push({ route: route === '/' ? '/' : route.replace(/\/$/, ''), file: rel, files: files.size, mb: bytes / 1048576, historyMb: historyBytes / 1048576 });
}

rows.sort((a, b) => b.mb - a.mb);
const fail = rows.filter(r => r.mb > FAIL_MB);
const warn = rows.filter(r => r.mb > WARN_MB && r.mb <= FAIL_MB);

if (args.has('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const shown = args.has('--all') ? rows : rows.filter(r => r.mb > SHOW_MB);
  console.log(`functions: ${rows.length} · largest ${rows[0]?.mb.toFixed(1) ?? 0} MB · warn > ${WARN_MB} MB · fail > ${FAIL_MB} MB (Vercel limit 250 MB)`);
  console.log('   MB   history-MB  files  route');
  for (const r of shown) {
    const flag = r.mb > FAIL_MB ? '  FAIL' : r.mb > WARN_MB ? '  WARN' : '';
    console.log(`${r.mb.toFixed(1).padStart(6)} ${r.historyMb.toFixed(1).padStart(10)} ${String(r.files).padStart(6)}  ${r.route}${flag}`);
  }
  if (!args.has('--all') && shown.length < rows.length) console.log(`(${rows.length - shown.length} functions ≤ ${SHOW_MB} MB hidden, --all to list)`);
}

if (warn.length) console.warn(`check:fn-size WARN: ${warn.map(r => `${r.route} ${r.mb.toFixed(1)} MB`).join(', ')}`);
if (fail.length) {
  console.error(`check:fn-size FAIL: ${fail.map(r => `${r.route} ${r.mb.toFixed(1)} MB`).join(', ')} > ${FAIL_MB} MB`);
  process.exit(1);
}
