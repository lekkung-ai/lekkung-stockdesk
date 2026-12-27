// @vitest-environment jsdom
// ตาราง Lekkung Growth ใน /scan-desk ต้องตรงกับ /lekkung ทุกหุ้นทุกคอลัมน์ (ข้อมูลจริงใน data/scans · ไม่มีราคาสด)
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import LekkungClient from '@/app/lekkung/LekkungClient';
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

const old = doc(renderToStaticMarkup(createElement(LekkungClient, { reportBar: null })));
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
