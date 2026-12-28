// @vitest-environment jsdom
// Market Stage หน้าเดียว (รายวัน / รายสัปดาห์) — ตัวกรอง "ขาขึ้นทั้งสองแบบ" เทียบไฟล์ข้อมูลจริง · สลับโหมดแล้วไม่ค้าง
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import marketStage from '@/data/scans/market_stage.json';
import weinstein from '@/data/scans/weinstein.json';
import { matchesAssetType, type AssetType } from '@/lib/fundFilter';
import { shortWeekly } from '@/lib/stageCompare';
import { loadMarketStageRecent } from '@/lib/marketStageRecentData';
import { loadWeek52 } from '@/lib/week52Data';
import { loadWeeklyStages } from '@/lib/weeklyStageData';
import MarketStageClient from './MarketStageClient';
import WeeklyStageView from './WeeklyStageView';
import { tfHref } from './StageSwitches';

const url = vi.hoisted(() => ({ q: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.q), usePathname: () => '/market-stage', useRouter: () => ({ push: () => {}, replace: () => {} }) }));
(globalThis as never as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  globalThis.fetch = (() => Promise.reject(new Error('off'))) as never;
});

type Row = Record<string, unknown> & { Ticker: string; Stage: string };
const daily = new Map((marketStage as unknown as Row[]).map(r => [r.Ticker, String(r.Stage_Confirmed || r.Stage)]));
const weekly = new Map((weinstein as unknown as Row[]).map(r => [r.Ticker, r.Stage]));
const bothUp = (type: AssetType) => [...daily.keys()].filter(t => ['S.Bull', 'Bull'].includes(daily.get(t)!) && !!weekly.get(t)?.includes('Stage 2') && matchesAssetType(t, type)).sort();
const props = { recent: loadMarketStageRecent(), week52: loadWeek52(), weekly: loadWeeklyStages() };

/** เปิดมุมมองรายวันแท็บ "ทั้งหมด" หรือรายสัปดาห์ แล้วคืนปุ่ม + แถว */
async function view(tf: 'day' | 'week', query: string) {
  url.q = query;
  const el = document.body.appendChild(document.createElement('div'));
  const root = createRoot(el);
  await act(async () => { root.render(tf === 'week' ? createElement(WeeklyStageView) : createElement(MarketStageClient, props)); });
  if (tf === 'day') await act(async () => { el.querySelector<HTMLButtonElement>('[data-mode="today"]')!.click(); });
  const rows = [...el.querySelectorAll('tbody tr')].filter(tr => tr.querySelector('[data-col="other-tf"]'));
  const out = {
    button: el.querySelector('[data-testid="ms-both-up"]')?.textContent,
    other: rows.map(tr => tr.querySelector('[data-col="other-tf"]')!.textContent),
    // ช่องแรก = ลำดับ + ชื่อหุ้น + ป้าย · อ่านชื่อจาก text node ของชื่อ
    tickers: rows.map(tr => [...tr.querySelector('td div')!.childNodes].find(n => n.nodeType === 3)!.textContent!),
    total: Number(/(\d[\d,]*)/.exec(el.querySelector('[data-testid="ms-both-up"]')?.textContent ?? '')?.[1].replace(/,/g, '')),
  };
  await act(async () => { root.unmount(); });
  el.remove();
  return out;
}

describe('ขาขึ้นทั้งสองแบบ', () => {
  it.each(['stock', 'fund', 'all'] as const)('N เท่ากันทั้งสองโหมดและตรงกับไฟล์ (%s)', async type => {
    const want = bothUp(type);
    const d = await view('day', `type=${type}&up=1`), w = await view('week', `tf=week&type=${type}&up=1`);
    expect(d.button).toBe(`ขาขึ้นทั้งสองแบบ ${want.length}`);
    expect(w.button).toBe(d.button);
    expect([...w.tickers].sort()).toEqual(want);
    // รายวันแบ่งหน้า 20 แถว — ทุกแถวที่เห็นต้องอยู่ในชุด
    expect(d.tickers.length).toBe(Math.min(20, want.length));
    for (const t of d.tickers) expect(want).toContain(t);
  });

  it('คอลัมน์อีกโหมดตรงกับไฟล์ · ไม่มีข้อมูล = —', async () => {
    const d = await view('day', ''), w = await view('week', 'tf=week');
    d.tickers.forEach((t, i) => expect(d.other[i], t).toBe(weekly.has(t) ? shortWeekly(weekly.get(t)!) : '—'));
    w.tickers.forEach((t, i) => expect(w.other[i], t).toBe(daily.get(t) ?? '—'));
  });
});

describe('สลับโหมด', () => {
  it('ล้าง stage / sort / page ของอีกโหมด เก็บเฉพาะ type และ up', () => {
    const from = new URLSearchParams('stage=Bull&sort=Price&dir=asc&page=9&type=all&up=1');
    expect(tfHref(from, 'week')).toBe('/market-stage?tf=week&type=all&up=1');
    expect(tfHref(new URLSearchParams('tf=week'), 'day')).toBe('/market-stage');
  });
  it('เปิดด้วยค่าของอีกโหมดค้างอยู่ใน URL ตารางไม่ว่าง', async () => {
    expect((await view('week', 'tf=week&stage=Bull&page=40')).tickers.length).toBeGreaterThan(0);
    expect((await view('day', 'stage=Stage+2')).tickers.length).toBeGreaterThan(0);
  });
  it('ลิงก์ /stage-analysis เดิมไปรายสัปดาห์', async () => {
    const config = (await import('@/next.config')).default;
    expect(await config.redirects!()).toContainEqual({ source: '/stage-analysis', destination: '/market-stage?tf=week', permanent: false });
  });
});
