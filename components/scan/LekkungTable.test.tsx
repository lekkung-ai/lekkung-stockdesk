// @vitest-environment jsdom
// ตาราง Lekkung Growth ใน /scan-desk ต้องตรงกับ /lekkung ทุกหุ้นทุกคอลัมน์ (ข้อมูลจริงใน data/scans · ไม่มีราคาสด)
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import LekkungPage from '@/app/lekkung/page';
import marketStage from '@/data/scans/market_stage.json';
import { adtvText, avgAdtvMap, lowLiquidity, withAvgAdtv } from '@/lib/lekkungColumns';
import { loadScanPage } from '@/lib/scanPagesData';
import { defaultSort, isServerOrder, SORT_KEYS, sortRows, sortValue, type SortKey } from '@/lib/scanSort';
import LekkungTable from './LekkungTable';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => '/lekkung', useRouter: () => ({ push: () => {}, replace: () => {} }) }));
vi.mock('@/lib/useLivePrices', () => ({ useLivePrices: () => ({ priceMap: {}, changePctMap: {}, fetchDone: false, fetchedAt: null }) }));

const data = loadScanPage('desk'), lk = data.lk!;
const rows = data.rows.filter(r => r.keys.includes('lekkung'));
const ordered = (k: SortKey, dir: 'asc' | 'desc') => sortRows(rows, { sort: k, dir }, (r, i) => sortValue('desk', 'lekkung', k, r, i, { price: lk.rows[r.ticker].Close, chg: r.chg }, lk.rows[r.ticker]));
const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const flat = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/[\s·]/g, '');

const old = doc(renderToStaticMarkup(LekkungPage())); // ผ่าน page จริง = ได้ ADTV เฉลี่ยจากจุดเตรียมข้อมูลเดียวกับเว็บ
const oldRows = [...old.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')]);
const next = doc(renderToStaticMarkup(createElement(LekkungTable, {
  lk, list: ordered('np', 'desc'), saved: new Set<string>(), live: r => ({ price: r.price, chg: r.chg, faded: false, title: '', real: null }),
  sort: defaultSort('lekkung'), onSort: () => {}, onOpen: () => {}, onHistory: () => {}, sortMenu: null,
})));
const newRows = [...next.querySelectorAll('tbody tr')];
const tickerOld = (tds: Element[]) => tds[0].querySelector('.font-bold')!.firstChild!.textContent!;

describe('ตาราง Lekkung Growth เทียบ /lekkung', () => {
  it('หุ้นครบชุดและลำดับเริ่มต้นเดียวกัน', () => {
    expect(rows.length).toBe(Object.keys(lk.rows).length);
    expect(newRows.map(tr => tr.getAttribute('data-row'))).toEqual(oldRows.map(tickerOld));
  });
  it('ทุกหุ้นทุกคอลัมน์ ต่าง 0', () => {
    const diff: string[] = [];
    for (const tds of oldRows) {
      const t = tickerOld(tds), tr = next.querySelector(`tbody tr[data-row="${t}"]`)!;
      const cell = (k: string) => tr.querySelector(`td[data-col="${k}"]`);
      const pairs: [string, string, string][] = [
        ['price', flat(tds[1]), flat(cell('chg')!.querySelector('[data-v="price"]'))],
        ['days', flat(tds[2]), flat(cell('days'))],
        ...(['first', 'pe', 'roe', 'rev', 'np', 'high52', 'ema10', 'mcap', 'adtv'] as const).map((k, i): [string, string, string] => [k, flat(tds[3 + i]), flat(cell(k))]),
        ['new', String(flat(tds[0]).includes('NEW')), String(flat(cell('name')).includes('NEW'))],
        ['sector', tds[0].querySelector('span.truncate')?.textContent ?? '', cell('name')!.querySelector('span.truncate')?.textContent ?? ''],
      ];
      for (const [k, a, b] of pairs) if (a !== b) diff.push(`${t} ${k}: ${a} ≠ ${b}`);
    }
    expect(diff).toEqual([]);
  });
  it('ADTV = ค่าเฉลี่ย 50 วันของ market_stage ทั้ง 2 หน้า (ไม่ใช่ยอดวันเดียวใน lekkung.json)', () => {
    const avg = new Map((marketStage as unknown as Record<string, unknown>[]).map(r => [r.Ticker as string, r['ADTV(MB)'] as number]));
    for (const r of rows) {
      expect(lk.rows[r.ticker].ADTV_MB, r.ticker).toBe(avg.get(r.ticker) ?? null);
      expect(r.adtv, r.ticker).toBe(avg.get(r.ticker) ?? null); // ชุดเดียวกับตัวกรอง ซื้อขาย ≥5
    }
  });
  it('ไม่มีค่าเฉลี่ย = "—" ไม่ขึ้น ⚠️ ไม่ใช้ยอดวันเดียวแทน · เรียงอยู่ท้าย', () => {
    const t = rows[0].ticker;
    const [s] = withAvgAdtv([{ ...lk.rows[t], ADTV_MB: 999 }], avgAdtvMap([{ Ticker: t, 'ADTV(MB)': null }], [t]));
    expect([s.ADTV_MB, adtvText(s), lowLiquidity(s)]).toEqual([null, '—', false]);
    for (const dir of ['asc', 'desc'] as const) {
      const list = sortRows(rows, { sort: 'adtv', dir }, (r, i) => sortValue('desk', 'lekkung', 'adtv', r, i, { price: r.price, chg: r.chg }, r.ticker === t ? s : lk.rows[r.ticker]));
      expect(list.at(-1)!.ticker, dir).toBe(t);
    }
  });
  it('เรียงได้ทุกคอลัมน์ 2 ทิศ · ค่าว่างท้าย', () => {
    for (const k of SORT_KEYS) for (const dir of ['asc', 'desc'] as const) {
      if (isServerOrder({ sort: k, dir })) continue;
      const values = ordered(k, dir).map((r, i) => sortValue('desk', 'lekkung', k, r, i, { price: lk.rows[r.ticker].Close, chg: r.chg }, lk.rows[r.ticker]));
      const have = values.filter(v => v != null);
      expect(values.slice(0, have.length), `${k} ${dir}`).toEqual(have);
      expect(have, `${k} ${dir}`).toEqual([...have].sort((a, b) => (typeof a === 'string' ? a.localeCompare(b as string) : (a as number) - (b as number)) * (dir === 'asc' ? 1 : -1)));
    }
  });
});
