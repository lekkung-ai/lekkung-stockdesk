// สูตรที่ยาวกว่าสูตรอื่น (eFin): แยกช่วงด้วย first_hit · สูตรอื่นหน้าตาเหมือนเดิม
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ScanTopNotes from '@/components/reportCard/ScanTopNotes';
import type { ScanReport, SetupEntry } from './reportCard';
import { allText, comparePeriods, periodStats, setCountText, sinceText } from './reportCardPeriods';
import { rcView } from './scanRc';

const s = (first_hit: string, return_pct: number, x: Partial<SetupEntry> = {}) => ({ ticker: 'A', status: 'closed', first_hit, entry_date: '2026-07-01', return_pct, ...x }) as SetupEntry;
const setups = [
  s('2026-02-02', 10), s('2026-06-30', 6), // ติดครั้งแรกก่อน 1 ก.ค. (แม้ซื้อ 1 ก.ค.) = ช่วงก่อน
  s('2026-07-01', -4), s('2026-08-03', 2),
  s('2026-08-04', 99, { excluded_outlier: true }), s('2026-08-05', 50, { status: 'open' }),
];
const scan = (first: string) => ({ scan_range: { first_date: first, last_date: '2026-12-25', n_days: 9 }, setups, setup_summary: { n_closed: 4, n_open: 1 }, horizons: {} }) as unknown as ScanReport;

describe('ช่วงเดียวกับสูตรอื่น', () => {
  it('แบ่งด้วย first_hit · ไม่นับไม้เปิดและไม้ผิดปกติ', () => {
    expect(periodStats(setups, '2026-07-01')).toEqual({ n: 2, avg: -1, winPct: 50, payoff: 0.5 });
    expect(periodStats(setups)).toMatchObject({ n: 4, avg: 3.5, winPct: 75 });
    const p = comparePeriods(scan('2026-01-05'))!;
    expect(sinceText(p)).toBe('ตั้งแต่ 1 ก.ค. (ช่วงเดียวกับสูตรอื่น): −1.00% · ชนะ 50% · 2 ไม้');
    expect(allText(p)).toBe('ทั้งหมดตั้งแต่ 5 ม.ค.: +3.50% · ชนะ 75% · 4 ไม้');
  });

  it('สูตรที่ไม่มีข้อมูลก่อน 1 มิ.ย. เหมือนเดิม', () => {
    expect(comparePeriods(scan('2026-06-24'))).toBeNull();
    expect(renderToStaticMarkup(<ScanTopNotes scanKey="sepa" scan={scan('2026-06-24')} />)).toBe('');
    const rc = { n: 100, winPct: 40, avgPct: 1, from: '2026-06-24', to: '2026-12-25', kind: 'scan' as const };
    const table = { '1': { d10: { avg: 2, winPct: 50, n: 60, nDays: 20, se: 1, nFlagged: 0 } } } as never;
    const old = rcView(rc, table, '1', { since: { from: '2026-06-24', days: 100 }, nextDay: null });
    expect(old).toEqual(rcView(rc, table, '1'));
    expect(old.main.startsWith('ไฟวันนี้ 1/3')).toBe(true);
    const long = rcView(rc, table, '1', { since: { from: '2026-01-05', days: 194 }, nextDay: null });
    expect(long).toMatchObject({ main: 'ตั้งแต่ ม.ค. · ไฟ 1/3: ชนะ 50% · +2.00% · 60 ครั้ง', sub: null });
  });

  it('บอกจำนวนที่เทียบ SET ได้เมื่อไม่ครบ', () => {
    expect(setCountText({ n: 376, n_set: 160 })).toBe('เทียบได้ 160 จาก 376 ครั้ง');
    expect(setCountText({ n: 376, n_set: 376 })).toBeNull();
    expect(setCountText({ n: 376 })).toBeNull();
  });
});
