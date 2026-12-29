import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// กันไฟล์ข้อมูลก้อนใหญ่หลุดเข้า browser อีก: ไล่ import ต่อจากทุกไฟล์ 'use client' (ไม่นับ import type)
const ROOT = path.resolve(__dirname, '..');
const EXTS = ['', '.ts', '.tsx', '.mjs', '/index.ts', '/index.tsx'];
const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[\w*{}\s,$]+?\sfrom\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const USE_CLIENT = /^(?:\s|\/\/.*\n|\/\*[\s\S]*?\*\/)*['"]use client['"]/;

const text = new Map<string, string>();
const read = (f: string) => {
  if (!text.has(f)) text.set(f, fs.readFileSync(f, 'utf-8').replace(/^\uFEFF/, ''));
  return text.get(f)!;
};
function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? path.join(ROOT, spec.slice(2)) : spec.startsWith('.') ? path.join(path.dirname(from), spec) : null;
  if (!base) return null;
  return EXTS.map(e => base + e).find(p => fs.existsSync(p) && fs.statSync(p).isFile()) ?? null;
}
const depsCache = new Map<string, string[]>();
function deps(f: string): string[] {
  if (!/\.(tsx?|mjs)$/.test(f)) return [];
  if (!depsCache.has(f)) depsCache.set(f, [...read(f).matchAll(IMPORT)].map(m => resolve(f, m[1] ?? m[2])).filter((p): p is string => !!p));
  return depsCache.get(f)!;
}
function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? sources(p) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}
/** ไฟล์ที่ import ถึง → ทางที่มาถึง (ไว้บอกในข้อความ error) */
function reach(entries: string[]): Map<string, string | null> {
  const via = new Map<string, string | null>(entries.map(e => [e, null]));
  const queue = [...entries];
  for (let f = queue.pop(); f; f = queue.pop()) for (const d of deps(f)) if (!via.has(d)) { via.set(d, f); queue.push(d); }
  return via;
}
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');
function chain(via: Map<string, string | null>, file: string): string | null {
  const full = path.join(ROOT, file);
  if (!via.has(full)) return null;
  const out: string[] = [];
  for (let f: string | null | undefined = full; f; f = via.get(f)) out.push(rel(f));
  return out.join(' <- ');
}

const clients = ['app', 'components', 'lib', 'context'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d)).flatMap(sources).filter(f => USE_CLIENT.test(read(f)));

describe('ไฟล์ข้อมูลใน browser', () => {
  it('ตัวไล่ import ใช้ได้จริง (เจอไฟล์ที่รู้ว่ามี)', () => {
    expect(clients.length).toBeGreaterThan(50);
    expect(chain(reach([path.join(ROOT, 'app/market-stage/MarketStageClient.tsx')]), 'data/scans/market_stage.json')).toContain('lib/strategyData/stage.ts');
  });

  it("ไฟล์ 'use client' (รวมที่ import ต่อ) ไม่พา report_card.json", () => {
    expect(chain(reach(clients), 'data/scans/report_card.json')).toBeNull();
  });

  // 334 KB ทุกหุ้นทุกฟิลด์ — server ต้องตัดเฉพาะที่แสดงแล้วส่งเป็น prop
  it("ไฟล์ 'use client' (รวมที่ import ต่อ) ไม่พา combined.json", () => {
    expect(chain(reach(clients), 'data/scans/combined.json')).toBeNull();
  });

  // SET + breadth 120 วัน และจะโตอีกเมื่อมี breadth_tradable — server ส่งเฉพาะค่าที่ใช้ (import type จาก lib/breadthData ได้)
  it("ไฟล์ 'use client' (รวมที่ import ต่อ) ไม่พา breadth.json", () => {
    expect(chain(reach(clients), 'data/scans/breadth.json')).toBeNull();
  });

  it('หน้าที่ตัดข้อมูลแล้วไม่พาไฟล์เดิมกลับเข้า browser', () => {
    for (const [file, banned] of [
      ['app/top-movers/TopMoversClient.tsx', ['market_stage', 'weinstein']],
      ['components/IndexConstituents.tsx', ['market_stage']],
      ['app/market-stage/MarketStageClient.tsx', []],
      ['components/SectorViewToggle.tsx', ['stage_all', 'rs_ranking']],
    ] as [string, string[]][]) {
      const via = reach([path.join(ROOT, file)]);
      for (const f of banned) expect(chain(via, `data/scans/${f}.json`), file).toBeNull();
    }
  });

  it('โครงทุกหน้า (Shell, เมนู, แถบบน, ช่องค้นหา) ไม่พา combined / sector_map', () => {
    for (const c of ['Shell', 'Sidebar', 'TopBar', 'SearchBox']) {
      const via = reach([path.join(ROOT, `components/${c}.tsx`)]);
      for (const f of ['combined', 'sector_map']) expect(chain(via, `data/scans/${f}.json`)).toBeNull();
    }
  });

  it('ไม่มีไฟล์ไหน import mockData (ข้อมูลบนเว็บต้องเป็นของจริง)', () => {
    const all = ['app', 'components', 'lib', 'context'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d)).flatMap(sources);
    expect(all.filter(f => /['"][^'"]*\/mockData['"]/.test(read(f))).map(rel)).toEqual([]);
    expect(fs.existsSync(path.join(ROOT, 'lib/mockData.ts'))).toBe(false);
  });

  // sector_map ไม่อยู่ในรายการ: การ์ดใน /stock (StrategyTable, StockInsightCards) ยังใช้
  it('/stock ไม่พาไฟล์สแกนทั้งก้อน (server ส่งเฉพาะของหุ้นนั้น)', () => {
    const via = reach([path.join(ROOT, 'components/StockDetailPage.tsx')]);
    for (const f of ['combined', 'market_stage', 'weinstein', 'macro_commodities']) expect(chain(via, `data/scans/${f}.json`)).toBeNull();
  });
});
