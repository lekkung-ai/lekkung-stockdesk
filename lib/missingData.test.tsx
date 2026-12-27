// @vitest-environment jsdom
// ข้อมูลไม่มี / โหลดไม่ได้ → "—" หรือบอกตรงๆ ห้ามแต่งค่า (ทั้งกรณีข้อมูลปกติและไม่มีข้อมูล)
import fs from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('1 จำนวนวันในสแกน', () => {
  it('มีข้อมูล = ตัวเลขเดิม · ไม่มี = null · เรียงแล้วค่าว่างอยู่ท้ายทั้งสองทิศ', async () => {
    vi.doMock('@/data/scans/scan_days.json', () => ({ default: { sepa: { AAA: 3, CCC: 9 } } }));
    const { daysInScan } = await import('./scanDays');
    const { compareNullLast } = await import('./sepaTier');
    expect(daysInScan('sepa', 'AAA')).toBe(3);
    expect(daysInScan('sepa', 'BBB')).toBeNull();
    expect(daysInScan('kell', 'AAA')).toBeNull();
    for (const [dir, want] of [['asc', ['AAA', 'CCC', 'BBB']], ['desc', ['CCC', 'AAA', 'BBB']]] as const) {
      expect(['BBB', 'CCC', 'AAA'].sort((a, b) => compareNullLast(daysInScan('sepa', a), daysInScan('sepa', b), dir))).toEqual(want);
    }
    vi.doUnmock('@/data/scans/scan_days.json');
  });

  it('ไม่มีหน้าไหนใส่ 1 แทนเอง', () => {
    for (const p of ['sepa/SepaClient', 'kell/KellClient', 'breakout/BreakoutClient', 'oneil/OneilClient']) {
      expect(fs.readFileSync(`app/${p}.tsx`, 'utf-8')).not.toMatch(/daysInScan\([^)]*\)\s*\?\?\s*-?\d/);
    }
    // ตารางสูตรใน /scan-desk (แทน /lekkung และ /lekkung-daytrade)
    for (const p of ['lib/scanPagesData.ts', 'components/scan/FormulaTable.tsx', 'components/scan/formulaTables.tsx']) {
      expect(fs.readFileSync(p, 'utf-8')).not.toMatch(/daysInScan\([^)]*\)\s*\?\?\s*-?\d/);
    }
  });
});

describe('2+3 Big Lot', () => {
  const json = (body: unknown, ok = true) => ({ ok, json: async () => body });
  const row = { symbol: 'AAA', transactions: 4, volume: 1000, value: 1, avgPrice: 1 };
  const fetcher = vi.fn(async (url: string) => {
    if (url.includes('d-has')) return json({ rows: [row] });
    if (url.includes('d-none')) return json({ rows: [] });
    if (url.includes('d-old')) return json({ set: { rows: [{ a: 'AAA', b: '2', c: '3', d: '4' }] } });
    if (url.includes('api')) return json({ error: 'fetch_failed', rows: [] });
    if (url.includes('d-404')) return json(null, false);
    throw new Error('offline');
  }) as unknown as typeof fetch;

  it('ไม่มีรายการ = 0 (นับ) · โหลดไม่ได้ = ไม่นับ · จำนวนรายการที่ไม่ได้ให้มา = null', async () => {
    const { loadBigLotDay, summarizeBigLot } = await import('./bigLot');
    const days = await Promise.all(['d-has', 'd-none', 'd-old', 'd-404', 'd-down'].map(d => loadBigLotDay(d, 'AAA', new Map(), fetcher)));
    expect(days.map(d => d.volume)).toEqual([1000, 0, 2000, null, null]);
    expect(days[2].row?.transactions).toBeNull();
    expect(days[0].row?.transactions).toBe(4);
    expect(summarizeBigLot(days)).toMatchObject({ counted: 3, failed: 2, total: 3000, average: 1000 });
    expect(summarizeBigLot(days.slice(3))).toMatchObject({ counted: 0, total: null, average: null });
  });
});

describe('4 ประกาศงบ', () => {
  it('อ่านไฟล์ได้ = 200 · อ่านไม่ได้ = 500 + no-store (ไม่ใช่รายการว่าง)', async () => {
    const { GET } = await import('@/app/api/earnings/route');
    const good = await GET();
    expect(good.status).toBe(200);
    expect((await good.json()).announcements.length).toBeGreaterThan(0);
    const real = (await import('fs')).default;
    vi.spyOn(real, 'readFileSync').mockImplementation(() => { throw new Error('ENOENT'); });
    const bad = await GET();
    expect(bad.status).toBe(500);
    expect(bad.headers.get('Cache-Control')).toBe('no-store');
    expect(await bad.json()).toEqual({ error: 'earnings_unavailable' });
  });
});

describe('5 เวลาข้อมูล', () => {
  it.each([
    ['breadth', 'breadthData', 'breadthGeneratedAt'],
    ['macro_commodities', 'macroData', 'macroGeneratedAt'],
  ])('%s: มีเวลา = ค่าเดิม · ไม่มี = null ไม่ใช่เวลาปัจจุบัน', async (file, mod, key) => {
    for (const [data, want] of [[{ generated_at: '2026-01-05T18:00:00+07:00' }, '2026-01-05T18:00:00+07:00'], [{}, null]] as const) {
      vi.resetModules();
      vi.doMock(`@/data/scans/${file}.json`, () => ({ default: data }));
      const m = (await (mod === 'breadthData' ? import('./breadthData') : import('./macroData'))) as Record<string, unknown>;
      expect(m[key]).toBe(want);
      if (mod === 'macroData') expect(m.macroSeriesDays).toBeNull();
    }
    vi.doUnmock(`@/data/scans/${file}.json`);
  });
});

describe('6 รายการเปลี่ยนแปลง Universe', () => {
  it.each([
    ['ไฟล์ปกติแต่ไม่มีรายการ', { new: [], delisted: [] }, false],
    ['โหลดไม่ได้', null, true],
    ['ไฟล์ผิดรูป', {}, true],
  ])('%s', async (_, raw, broken) => {
    vi.doMock('@/lib/universeChangesData', async () => ({ ...(await vi.importActual<object>('@/lib/universeChangesData')), universeChangesRaw: raw }));
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    const { default: Page } = await import('@/app/settings/SettingsClient');
    const box = document.createElement('div');
    const root = createRoot(box);
    await act(async () => { root.render(<Page scanned={[]} />); });
    expect(box.textContent?.includes('โหลดรายการเปลี่ยนแปลงไม่ได้')).toBe(broken);
    expect(box.textContent?.includes('ค้างตรวจสอบในขณะนี้')).toBe(!broken);
    act(() => root.unmount());
    vi.doUnmock('@/lib/universeChangesData');
  });
});
