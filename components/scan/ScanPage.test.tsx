// แถบเตือนและลิงก์จาก Overview ของ /scanner และ /scan-desk (ข้อมูลจำลอง · render ฝั่ง server)
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScanPageData, ScanStock } from '@/lib/scanPages';
import ScanPage from './ScanPage';

const nav = vi.hoisted(() => ({ query: '', stale: false }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(nav.query) }));
vi.mock('@/components/StaleScanBar', () => ({ useIsScanStale: (at: string | null) => nav.stale && at === '2026-01-05T18:00:00' }));
vi.mock('@/lib/scanGeneratedAt', () => ({ newestScanGeneratedAt: () => null }));
vi.mock('@/lib/useLivePrices', () => ({ useLivePrices: () => ({ priceMap: {}, changePctMap: {}, fetchDone: true, fetchedAt: null }) }));

const stock = (ticker: string, o: Partial<ScanStock> = {}): ScanStock => ({
  ticker, name: '', price: 10, chg: 1, stage: 'Bull', stageDays: 1, pending: null, rs: 80, adtv: 9, pe: null, high52: null, valueMb: null, subsector: null, vsSet: null, efinDays: null,
  keys: ['sepa', 'kell'], fresh: [], cross: [], crossListed: false, chips: [], why: {}, seen: {}, chart: 'none', first: {}, closes: [], ema50: [], ...o,
});
const data = (o: Partial<ScanPageData> = {}): ScanPageData => ({
  page: 'scanner', rows: [stock('AAA'), stock('BBB', { keys: ['sepa'], adtv: 1 })], picks: [], labels: { sepa: 'SEPA', kell: 'Kell' }, elsewhere: ['ZZZ'], light: null, overviewAsOf: null,
  generatedAt: '2026-01-05T18:00:00', scanDate: '2026-01-05', tradeDate: '2026-01-05', dates: [], set: null, ...o,
});
const html = (d: ScanPageData) => renderToStaticMarkup(<ScanPage data={d} />);
beforeEach(() => { nav.query = ''; nav.stale = false; });

describe('แถบเตือน', () => {
  it('ปกติไม่มีแถบ', () => expect(html(data())).not.toMatch(/qs-date-mismatch|qs-failed|qs-need-banner|qs-elsewhere|pipeline อาจมีปัญหา/));
  it('ข้อมูลเก่า', () => { nav.stale = true; expect(html(data())).toContain('pipeline อาจมีปัญหา'); });
  it('ข้อมูลคนละวัน (/scan-desk)', () => expect(html(data({ page: 'desk', tradeDate: '2026-01-02' }))).toContain('qs-date-mismatch'));
  it('ดึงสูตรไม่สำเร็จ ห้ามเป็น 0', () => {
    const out = html(data({ page: 'desk', picks: [{ key: 'th_52w_high', label: '52W high', about: '', ok: false, hasFresh: false, total: 0, excluded: 0, rc: null, byLight: null }] }));
    expect(out).toContain('qs-failed');
    expect(out).toContain('ดึงไม่สำเร็จ');
  });
  it('หุ้นของอีกหน้า', () => { nav.query = 'ticker=zzz'; expect(html(data())).toContain('qs-elsewhere'); });
});

describe('ลิงก์จาก Overview', () => {
  it('?need=sepa,kell&adtv=0&stage=all = แบนเนอร์ + ปุ่มล้าง + เฉพาะตัวที่ติดทั้งคู่', () => {
    nav.query = 'tab=all&need=sepa,kell&adtv=0&stage=all';
    const out = html(data());
    expect(out).toContain('qs-need-banner');
    expect(out).toContain('qs-need-clear');
    expect(out).toContain('data-row="AAA"');
    expect(out).not.toContain('data-row="BBB"');
  });
  it('?tab=today = แสดงเฉพาะกลุ่มเข้าได้ + ปุ่มดูทุกสถานะ', () => {
    nav.query = 'tab=today';
    const out = html(data());
    expect(out).toContain('qs-state-banner');
    expect(out).toContain('qs-empty-all');
  });
});
