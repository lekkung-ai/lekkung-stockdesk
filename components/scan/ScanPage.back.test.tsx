// @vitest-environment jsdom
// มือถือ: รายชื่อ → รายละเอียด → ย้อนกลับ ต้องได้รายชื่อเหมือนก่อนเปิด
// จำลอง Next: ตัวรับ popstate ของ router ลงทะเบียนก่อนหน้า และ React วาดทันที (ลำดับนี้คือต้นเหตุที่เฝ้าดูเคยพับ)
// ตัวรับของหน้าต้องไม่ใช้ capture: jsdom จะเรียกก่อนของ Next ซึ่งไม่ตรงกับ Chrome จริง
import { act, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScanPageData, ScanStock } from '@/lib/scanPages';
import type { PlanChip } from '@/lib/strategyPage';
import ScanPage from './ScanPage';

const router = vi.hoisted(() => ({ query: '', subs: new Set<() => void>() }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => {
    const q = useSyncExternalStore(cb => { router.subs.add(cb); return () => router.subs.delete(cb); }, () => router.query);
    return new URLSearchParams(q);
  },
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock('@/components/StaleScanBar', () => ({ useIsScanStale: () => false }));
vi.mock('@/lib/scanGeneratedAt', () => ({ newestScanGeneratedAt: () => null }));
vi.mock('@/lib/useLivePrices', () => ({ useLivePrices: () => ({ priceMap: {}, changePctMap: {}, fetchDone: true, fetchedAt: null }) }));
vi.mock('./StockDetail', () => ({ default: ({ s }: { s: { ticker: string } }) => <div data-testid="qs-detail" data-ticker={s.ticker} /> }));

const chip = (color: PlanChip['color']): PlanChip => ({ key: 'rs7', color, status: 'x', short: 'x', entry: 10, toEntryPct: 2, stop: null, cutNote: null, next: '', note: null });
const stock = (ticker: string, color: PlanChip['color']): ScanStock => ({
  ticker, name: '', price: 10, chg: 1, stage: 'Bull', stageDays: 1, pending: null, rs: 80, adtv: 9, pe: null, high52: null, valueMb: null, subsector: null, vsSet: null, efinDays: null,
  keys: ['rs7'], fresh: [], cross: [], crossListed: false, chips: [chip(color)], why: {}, seen: {}, chart: 'none', first: {}, closes: [], ema50: [],
});
const data: ScanPageData = {
  page: 'scanner', rows: [stock('NEAR', 'yellow'), stock('W1', 'gray'), stock('W2', 'gray'), stock('W3', 'gray')], picks: [], labels: { rs7: 'RS-7' }, elsewhere: [], light: null, overviewAsOf: null,
  generatedAt: '2026-01-05T18:00:00', scanDate: '2026-01-05', tradeDate: '2026-01-05', dates: [], set: null,
};

let box: HTMLElement, scroller: HTMLElement, root: Root, top = 0;
const original = { push: window.history.pushState.bind(window.history), replace: window.history.replaceState.bind(window.history) };
const sync = () => flushSync(() => { router.query = new URLSearchParams(window.location.search).toString(); router.subs.forEach(f => f()); });

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
  // Next ห่อ history: ค่าที่หน้าเขียน (ไม่มี __NA) → useSearchParams ตาม · ตัวรับ popstate ของมันมาก่อนของหน้า
  for (const [name, fn] of [['pushState', original.push], ['replaceState', original.replace]] as const) {
    window.history[name] = (state: unknown, unused: string, url?: string | URL | null) => {
      fn(state, unused, url);
      if (!(state as { __NA?: boolean } | null)?.__NA) queueMicrotask(() => { router.query = new URLSearchParams(window.location.search).toString(); router.subs.forEach(f => f()); });
    };
  }
  window.addEventListener('popstate', sync);
});

const $ = (s: string) => box.querySelector<HTMLElement>(s);
const rows = () => [...box.querySelectorAll('[data-testid=qs-list] [data-row]')].map(e => e.getAttribute('data-row'));
const tick = (ms = 30) => act(() => new Promise<void>(r => setTimeout(r, ms)));
/** กดเมนู / ลิงก์ แบบ Next: วาดด้วย URL ใหม่ก่อน แล้วค่อยเขียนลง history */
const navigate = async (url: string) => {
  await act(async () => {
    flushSync(() => { router.query = url.split('?')[1] ?? ''; router.subs.forEach(f => f()); });
    original.push({ __NA: true }, '', url);
  });
  await tick();
};
const click = async (s: string) => { await act(async () => { $(s)!.click(); }); await tick(); };
const go = async (dir: 'back' | 'forward') => { await act(async () => { window.history[dir](); await new Promise(r => setTimeout(r, 30)); }); await tick(); };
const mount = async (url: string) => {
  original.replace(null, '', url);
  router.query = new URLSearchParams(window.location.search).toString();
  scroller = document.body.appendChild(document.createElement('div'));
  scroller.id = 'app-scroll';
  Object.defineProperty(scroller, 'scrollTop', { get: () => top, set: (y: number) => { top = y; } });
  scroller.scrollTo = ((_x: number, y: number) => { top = y; }) as typeof scroller.scrollTo;
  box = scroller.appendChild(document.createElement('div'));
  root = createRoot(box);
  await act(async () => { root.render(<ScanPage data={data} />); });
  await tick();
};

beforeEach(() => { top = 0; });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; });

describe('มือถือ: ย้อนกลับจากรายละเอียด', () => {
  const openW2 = async () => {
    await mount('/scanner');
    await click('[data-testid=qs-watch-toggle]');
    top = 1500;
    await click('[data-testid=qs-list] [data-row=W2]');
    expect($('[data-testid=qs-detail]')?.dataset.ticker).toBe('W2');
  };
  const expectList = () => {
    expect($('[data-testid=qs-detail]')).toBeNull();
    expect($('[data-testid=qs-watch-toggle]')?.getAttribute('aria-expanded')).toBe('true');
    expect(rows()).toEqual(['NEAR', 'W1', 'W2', 'W3']);
    expect(top).toBe(1500);
  };

  it('ปุ่มย้อนกลับของเครื่อง: เฝ้าดูยังกาง ตำแหน่งเดิม · ไปข้างหน้าแล้วกลับอีกได้', async () => {
    await openW2();
    await go('back');
    expectList();
    await go('forward');
    expect($('[data-testid=qs-detail]')?.dataset.ticker).toBe('W2');
    await go('back');
    expectList();
  });
  it('ปุ่ม "กลับไปรายชื่อ"', async () => {
    await openW2();
    await act(async () => { $('[data-testid=qs-back]')!.click(); await new Promise(r => setTimeout(r, 30)); });
    await tick();
    expectList();
  });
  it('กดเมนูซ้ำ (นำทางจริง) หลังรอเกิน 0.3 วิ ยังรีเซ็ต', async () => {
    await mount('/scanner');
    await click('[data-testid=qs-watch-toggle]');
    await navigate('/scanner?adtv=0');
    await click('[data-testid=qs-watch-toggle]');
    await tick(400);
    await navigate('/scanner');
    expect($('[data-testid=qs-watch-toggle]')?.getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toEqual(['NEAR']);
  });
});
