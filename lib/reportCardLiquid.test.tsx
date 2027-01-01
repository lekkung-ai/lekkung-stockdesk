import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LiquidBox from '@/components/reportCard/LiquidBox';
import raw from '@/data/scans/report_card.json';
import { adtvAt, setupAdtv } from '../scripts/setup-adtv.mjs';
import { toEdgeText } from './breakoutColumns';
import { dualButtonCount } from './buttonCounts';
import type { ReportCardFile, ScanReport, SetupEntry } from './reportCard';
import { clusterSe, liquidStats } from './reportCardLiquid';
import { loadScanPage } from './scanPagesData';
import { listOf, viewFromUrl } from './scannerView';

const days = [['2026-06-24', new Map([['A', 9]])], ['2026-07-02', new Map([['A', 7], ['B', 3]])], ['2026-08-20', new Map([['C', 8]])]] as [string, Map<string, number>][];
const s = (ticker: string, return_pct: number, o = {}) => ({ ticker, first_hit: '2026-07-02', status: 'closed', return_pct, ...o }) as unknown as SetupEntry;

describe('สภาพคล่องวันแรกที่ติดสแกน', () => {
  it('วันนั้น → วันก่อนหน้า → วันถัดไป · เกิน 14 วัน = ไม่มี', () => {
    expect(adtvAt(days, 'A', '2026-07-02')).toBe(7);
    expect(adtvAt(days, 'A', '2026-06-30')).toBe(9);
    expect(adtvAt(days, 'B', '2026-06-25')).toBe(3);
    expect(adtvAt(days, 'A', '2026-07-20')).toBeNull();
    expect(adtvAt(days, 'C', '2026-07-02')).toBeNull();
  });
  it('เฉพาะไม้ที่ปิดแล้ว · ไฟล์หาย = ว่าง', () => {
    expect(setupAdtv({ scans: { x: { setups: [s('A', 1), s('B', 1, { status: 'open' }), s('C', 1)] } } }, days)).toEqual({ x: { 'A|2026-07-02': 7 } });
    expect(setupAdtv(undefined, days)).toEqual({});
  });
});

describe('แยกผลตามสภาพคล่อง', () => {
  it('≥ 5 ลบ. / น้อยกว่า / ไม่มีข้อมูล · ไม่นับไม้ผิดปกติและไม้ที่ยังถือ', () => {
    const x = liquidStats([s('A', 4), s('E', -2), s('B', -6), s('Z', 9), s('A', 80, { excluded_outlier: true }), s('A', 50, { status: 'open' })], { 'A|2026-07-02': 7, 'E|2026-07-02': 5, 'B|2026-07-02': 4.99 })!;
    expect([x.liquid.n, x.liquid.avg, x.liquid.winPct, x.thin.n, x.thin.avg, x.unknown, x.all.n]).toEqual([2, 1, 50, 1, -6, 1, 4]);
  });
  it('ไม่มีข้อมูลสภาพคล่อง → null (หน้าใช้ผลเดิม)', () => {
    expect(liquidStats([s('A', 1)], undefined)).toBeNull();
    expect(liquidStats([s('A', 1)], {})).toBeNull();
    expect(liquidStats([], { 'A|2026-07-02': 7 })).toBeNull();
  });
  it('± จับกลุ่มตามวัน', () => {
    expect(clusterSe([{ day: 'a', v: 1 }, { day: 'b', v: -1 }])).toBeCloseTo(Math.SQRT2 / 2);
    expect(clusterSe([{ day: 'a', v: 1 }, { day: 'a', v: 3 }])).toBeNull();
  });
  it('ไฟล์จริง: รวมทุกหุ้น = setup_summary เดิมทุกสูตร', () => {
    for (const [id, c] of Object.entries((raw as unknown as ReportCardFile).scans)) {
      const sum = c.setup_summary!;
      if (!sum.n_closed) continue;
      const x = liquidStats(c.setups, { 'x|y': 1 })!;
      expect(x.all.n, id).toBe(sum.n_closed);
      expect(x.all.avg!, id).toBeCloseTo(sum.avg_return_pct!, 1);
    }
  });
  it('กล่องหน้าละเอียดบอกครบ 3 แถวและบอกว่ายังไม่หักต้นทุน', () => {
    const html = renderToStaticMarkup(createElement(LiquidBox, { scan: { setup_summary: { n_closed: 2 }, setups: [s('A', 4), s('B', -6)], horizons: {} } as unknown as ScanReport, adtv: { 'A|2026-07-02': 7, 'B|2026-07-02': 3 } }));
    for (const t of ['≥ 5 ลบ./วัน', 'หุ้นซื้อขายน้อยกว่านั้น', 'รวมทุกหุ้น', 'ยังไม่หักค่าธรรมเนียม']) expect(html).toContain(t);
  });
});

describe('จุดเล็กรอบเดียวกัน', () => {
  it('Dual Pass บน Overview = จำนวนที่เห็นเมื่อกดการ์ด', () => {
    const d = loadScanPage('scanner');
    const v = viewFromUrl('scanner', new URLSearchParams('tab=all&need=sepa,kell&stage=all'), d.rows, d.picks.map(p => p.key));
    expect(dualButtonCount()).toBe(listOf(d.rows, v, new Set()).length);
  });
  it('ระยะถึงขอบบนขึ้น ≈ เมื่อมาจากราคาปรับปันผล', () => {
    expect(toEdgeText({ low: 1, high: 2, away: 1.46, approx: true })).toBe('อีก ≈ 1.5% ถึงขอบบน');
    expect(toEdgeText({ low: 1, high: 2, away: 1.46, approx: false })).toBe('อีก 1.5% ถึงขอบบน');
  });
});
