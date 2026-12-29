// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTradable, type BreadthRow } from '@/lib/breadthData';
import type { NetRow } from '@/lib/breadthView';
import BreadthClient from './BreadthClient';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type R = { date: string };
const got: Record<string, R[]> = {};
vi.mock('@/components/breadth/SetIndexChart', () => ({ default: (p: { bars: R[] }) => { got.set = p.bars; return <i data-testid="chart-set" />; } }));
vi.mock('@/components/breadth/BreadthLineChart', () => ({ default: (p: { rows: R[] }) => { got.ma = p.rows; return <i data-testid="chart-ma" />; } }));
vi.mock('@/components/breadth/NetBarChart', () => ({ default: (p: { rows: R[]; testId: string }) => { got[p.testId] = p.rows; return <i data-testid={p.testId} />; } }));

// ข้อมูลทดสอบ 120 วัน (ไม่ใช่ข้อมูลจริง)
const dates = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 6, 1 + i)).toISOString().slice(0, 10));
const rows = dates.map((date, i) => ({ date, pct_above_ma10: 40, pct_above_ma20: 40, pct_above_ma50: 30, pct_above_ma200: 40, denom_ma50: 816, pct_new_52wh: 1, pct_new_52wl: 2, denom_52w: 800 + (i % 3) })) as BreadthRow[];
const raw = {
  min_adtv_mb: 5, adtv_window: 50,
  rows: dates.map((date, i) => ({
    date, n: 180 + (i % 7), pct_above_ma10: 60, pct_above_ma20: i < 5 ? null : 61, pct_above_ma50: i === 50 ? null : 62, pct_above_ma200: 63,
    advances: i === 60 ? null : 90 + (i % 5), declines: 60, unchanged: 36, all_advances: 200, all_declines: 380, all_unchanged: null,
  })),
};
const props: ComponentProps<typeof BreadthClient> = {
  generatedAt: '2026-12-29T18:05:00+07:00', rows, stage: null, light: null, lastFtd: null, tradable: null,
  bars: dates.map(date => ({ date, open: 1, high: 1, low: 1, close: 1, volume: 1, marker: null })),
  config: { ma_periods: [], new_high_low_window: 252, dd_min_decline_pct: 0.2, ftd_min_gain_pct: 1.5, ftd_window_start_day: 4, ftd_window_end_day: 10 },
};

let done = () => {};
afterEach(() => done());
function render(history?: ComponentProps<typeof BreadthClient>['history']) {
  for (const k of Object.keys(got)) delete got[k];
  const box = document.createElement('div'), root = createRoot(box);
  act(() => root.render(<BreadthClient {...props} history={history} />));
  done = () => act(() => root.unmount());
  const $ = (id: string) => box.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const click = (el: HTMLElement | undefined | null) => act(() => el!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  return { box, $, click };
}

describe('ไม่มี breadth_tradable = หน้าเหมือนเดิม', () => {
  it.each([['ไม่มี key', undefined], ['null', null], ['ไม่ใช่ object', []], ['ไม่มี rows', { min_adtv_mb: 5 }], ['ไม่มีเกณฑ์', { rows: raw.rows }], ['วันที่ไม่ตรงเลย', { min_adtv_mb: 5, rows: [{ date: '2020-01-01' }] }]])('%s → null', (_, x) => {
    expect(readTradable(x, dates)).toBeNull();
  });
  it('ไม่มีปุ่มสลับ ไม่มีกราฟใหม่ และ DOM เท่ากับตอนไม่ส่งค่า', () => {
    const a = render(undefined).box.innerHTML; done();
    const { box, $ } = render(readTradable(null, dates));
    expect(box.innerHTML).toBe(a);
    expect([$('set-all'), $('updown')]).toEqual([null, null]);
    expect(got.ma).toEqual(rows);
    expect(box.textContent).toContain('คิดจากหุ้นที่มีราคาวันนี้ 816 ตัว');
    expect(box.textContent).not.toContain('หุ้นใหญ่กดดัชนี');
  });
});

describe('มี breadth_tradable', () => {
  const history = readTradable(raw, dates)!;
  it('เริ่มที่ซื้อขายได้จริง · กดสลับเปลี่ยนทั้งสองกราฟ', () => {
    const { $, click, box } = render(history);
    expect($('set-liquid')!.textContent).toBe('ซื้อขาย ≥ 5 ลบ./วัน');
    expect($('set-liquid')!.getAttribute('aria-pressed')).toBe('true');
    expect((got.ma as BreadthRow[]).at(-1)!.pct_above_ma50).toBe(62);
    expect($('updown-today')!.textContent).toBe('วันล่าสุด: ขึ้น 94 · ลง 60 · เท่าเดิม 36');
    click($('set-all'));
    expect((got.ma as BreadthRow[]).at(-1)!.pct_above_ma50).toBe(30);
    expect($('updown-today')!.textContent).toBe('วันล่าสุด: ขึ้น 200 · ลง 380 · เท่าเดิม —');
    expect((got['chart-updown'] as NetRow[]).at(-1)).toEqual({ date: dates[119], up: 200, down: 380, flat: null });
    expect(box.textContent).toContain('หุ้นใหญ่กดดัชนี');
  });
  it('ทุกช่วงวันและทุกชุด: วันที่ของสามกราฟตรงกัน · ค่า null ยังกินช่องวันที่', () => {
    const { $, click, box } = render(history);
    for (const id of ['set-liquid', 'set-all']) {
      click($(id));
      for (const n of [30, 60, 120]) {
        click([...box.querySelectorAll('button')].find(b => b.textContent === String(n)));
        const d = (k: string) => got[k].map(r => r.date);
        expect(d('set')).toHaveLength(n);
        expect(d('ma')).toEqual(d('set'));
        expect(d('chart-updown')).toEqual(d('set'));
      }
    }
    click($('set-liquid'));
    expect((got['chart-updown'] as NetRow[])[60].up).toBeNull();
    expect((got.ma as BreadthRow[])[50].pct_above_ma50).toBeNull();
  });
  it('แถวหาย / ฟิลด์ผิดชนิด → null เฉพาะช่องนั้น', () => {
    const h = readTradable({ min_adtv_mb: 5, rows: [null, { ...raw.rows[0], n: '180', declines: 'x' }, { ...raw.rows[2] }] }, dates.slice(0, 3))!;
    expect(h.rows.map(r => r.date)).toEqual(dates.slice(0, 3));
    expect([h.rows[0].n, h.rows[0].liquid, h.rows[0].all?.up, h.rows[1].pct_above_ma10, h.rows[2].liquid?.up]).toEqual([null, null, 200, null, 92]);
  });
});
