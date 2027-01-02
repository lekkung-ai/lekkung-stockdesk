#!/usr/bin/env node
// ขนาด JS ที่ browser ต้องโหลดตอนเปิดหน้า (จาก .next หลัง next build) เทียบกับเพดานต่อหน้า
// ที่มา: /kell /sepa ฯลฯ เคยพา report_card.json ทั้งไฟล์ (2.8 MB) เข้า browser — หน้าละ ~5 MB โดยไม่มีใครเห็น (2026-12-24)
//   npm run check:page-js              หน้าที่มีเพดาน
//   npm run check:page-js -- --all     ทุกหน้า
// เกินเพดาน = มีไฟล์ข้อมูลหลุดเข้า client: ให้ server component ตัดเฉพาะที่ใช้แล้วส่งเป็น prop (ดู app/rs-leaders/page.tsx)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';

export const BUDGET = {
  // หน้า / = ส่วนที่ทุกหน้าโหลด (เมนู, ช่องค้นหา) — ค่าจริง ~650 KB หลังเลิกพา combined + sector_map
  '/': { kb: 700, gz: 220 },
  // หน้าที่เคยพา combined.json ทั้งไฟล์ (2026-12-24): เพดาน ~8% เหนือค่าจริง
  '/market-stage': { kb: 1430, gz: 365 },
  '/top-movers': { kb: 830, gz: 245 },
  '/set-index/[index]': { kb: 760, gz: 220 },
  '/sector/[slug]': { kb: 800, gz: 230 },
  '/calculator': { kb: 690, gz: 212 },
  '/settings': { kb: 780, gz: 225 },
  '/calendar': { kb: 720, gz: 222 },
  '/stock/[ticker]': { kb: 1150, gz: 345 },
};

const root = process.cwd();
const app = path.join(root, '.next', 'server', 'app');
const CHUNK = /(?:_next\/)?(static\/[^"'\\\s?]+?\.js)/g;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === 'page_client-reference-manifest.js') out.push(p);
  }
  return out;
}

const sizes = new Map();
function size(rel) {
  if (!sizes.has(rel)) {
    const b = fs.readFileSync(path.join(root, '.next', rel));
    sizes.set(rel, [b.length, zlib.gzipSync(b).length]);
  }
  return sizes.get(rel);
}

/** หน้า static → ไฟล์ HTML ที่ build ไว้ · หน้า dynamic → entryJSFiles ของหน้า + ไฟล์ที่ทุกหน้าโหลด (shared) */
function chunksOf(route, manifest, shared) {
  const html = path.join(app, `${route === '/' ? 'index' : route.slice(1)}.html`);
  if (fs.existsSync(html)) return new Set([...fs.readFileSync(html, 'utf-8').matchAll(CHUNK)].map(m => m[1]));
  const ctx = { globalThis: {} };
  vm.runInNewContext(fs.readFileSync(manifest, 'utf-8'), ctx);
  const m = Object.values(ctx.globalThis.__RSC_MANIFEST ?? {})[0];
  return new Set([...shared, ...Object.values(m?.entryJSFiles ?? {}).flat()]);
}

if (!fs.existsSync(app)) {
  console.error('check:page-js: .next/server/app not found - run `next build` first');
  process.exit(2);
}
// ไฟล์ที่ทุกหน้าโหลดจริง = ไฟล์ที่ซ้ำกันใน HTML ของทุกหน้า static ในรายการ (HTML ของ / อย่างเดียวมีโค้ดเฉพาะหน้าแรกปนมา)
const statics = Object.keys(BUDGET).filter(r => fs.existsSync(path.join(app, `${r === '/' ? 'index' : r.slice(1)}.html`)));
const shared = statics.length < 2 ? chunksOf('/', null, [])
  : statics.map(r => chunksOf(r, null, [])).reduce((a, b) => new Set([...a].filter(x => b.has(x))));
const rows = walk(app).map(f => {
  const route = '/' + path.relative(app, path.dirname(f)).split(path.sep).filter(s => s && !/^\(.*\)$/.test(s)).join('/');
  const s = [...chunksOf(route, f, shared)].map(size);
  return { route, kb: s.reduce((a, x) => a + x[0], 0) / 1024, gz: s.reduce((a, x) => a + x[1], 0) / 1024 };
}).sort((a, b) => b.kb - a.kb);

const all = process.argv.includes('--all');
const bad = [];
console.log('    KB    gzip  route');
for (const r of rows) {
  const b = BUDGET[r.route];
  const over = !!b && (r.kb > b.kb || r.gz > b.gz);
  if (over) bad.push(r.route);
  if (all || b) console.log(`${r.kb.toFixed(0).padStart(6)} ${r.gz.toFixed(0).padStart(7)}  ${r.route}${b ? `  (max ${b.kb} / ${b.gz})` : ''}${over ? '  FAIL' : ''}`);
}
const missing = Object.keys(BUDGET).filter(k => !rows.some(r => r.route === k));
if (missing.length) {
  console.error(`check:page-js: no build output for ${missing.join(', ')}`);
  process.exit(2);
}
if (bad.length) {
  console.error(`check:page-js FAIL: ${bad.join(', ')} - a data file probably reached the client bundle`);
  process.exit(1);
}
