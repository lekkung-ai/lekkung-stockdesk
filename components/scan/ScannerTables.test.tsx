// @vitest-environment jsdom
// ตาราง Oliver Kell / CAN SLIM ใน /scanner ต้องตรงกับไฟล์ข้อมูลทุกหุ้นทุกคอลัมน์ (data/scans จริง · ไม่มีราคาสด)
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import kellFile from '@/data/scans/oliver_kell.json';
import marketStage from '@/data/scans/market_stage.json';
import oneilFile from '@/data/scans/oneil.json';
import combined from '@/data/scans/combined.json';
import scanDays from '@/data/scans/scan_days.json';
import { formatPE } from '@/components/StrategyTable';
import { listableWhy } from '@/lib/breakoutColumns';
import { kellButtonCount } from '@/lib/buttonCounts';
import { currentHref, tableHref } from '@/lib/formulaTable';
import { rowsOf } from '@/lib/quantScannerInputs';
import { loadScanPage } from '@/lib/scanPagesData';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from '@/lib/liquidity';
import { defaultSort, sortRows, sortValue, type SortKey } from '@/lib/scanSort';
import FormulaTable from './FormulaTable';
import ScanPage from './ScanPage';
import { FORMULA_SPECS } from './formulaTables';

const url = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), usePathname: () => '/scanner', useRouter: () => ({ push: () => {}, replace: () => {} }) }));

type Row = Record<string, unknown> & { Ticker: string };
const data = loadScanPage('scanner'), tables = data.tables!;
const FILES = { kell: kellFile as unknown as Row[], oneil: oneilFile as unknown as Row[] };
const IDS = ['kell', 'oneil'] as const;
type Id = (typeof IDS)[number];
const rowsFor = (id: Id) => data.rows.filter(r => r.keys.includes(id));
const others = (id: Id) => tables[id]!.others!;
const valueOf = (id: Id, k: SortKey) => (r: (typeof data.rows)[number], i: number) => sortValue('scanner', id, k, r, i, { price: r.price, chg: r.chg }, tables[id]!.rows[r.ticker] as never);
const doc = (id: Id, list: typeof data.rows) => new DOMParser().parseFromString(renderToStaticMarkup(createElement(FormulaTable, {
  id, data: tables[id]!, list, saved: new Set<string>(), live: r => ({ price: r.price, chg: r.chg, faded: false, title: '', real: null }),
  sort: defaultSort(id), onSort: () => {}, onOpen: () => {}, onHistory: () => {}, sortMenu: null,
})), 'text/html');
const flat = (v: unknown) => String(v ?? '').replace(/[\s·]/g, '');
const cell = (d: Document, t: string, k: string) => flat(d.querySelector(`tbody tr[data-row="${t}"] td[data-col="${k}"]`)?.textContent);
const num = (v: unknown) => (typeof v === 'number' ? v : null);
const fix = (v: unknown, nd: number, unit = '') => (num(v) == null ? '—' : `${(v as number).toFixed(nd)}${unit}`);
const days = scanDays as unknown as Record<string, Record<string, number>>;
const adtv = new Map((marketStage as unknown as Row[]).map(r => [r.Ticker, num(r['ADTV(MB)'])]));
const rs = new Map(rowsOf(combined).map(r => [r.ticker as string, num(r.rs_score)]));

describe.each(IDS)('ตาราง %s ใน /scanner เทียบไฟล์สแกน', id => {
  const file = FILES[id], byTicker = new Map(file.map(r => [r.Ticker, r]));
  const listed = rowsFor(id), hidden = listed.filter(r => !inMinAdtv(r.adtv, DEFAULT_MIN_ADTV_MB));

  it('ปุ่ม + ซ่อน + อีก N ตัว = จำนวนในไฟล์ · ไม่ซ้ำ ไม่ขาด', () => {
    const all = [...listed.map(r => r.ticker), ...others(id).map(o => o.stock.ticker)];
    expect(all.length).toBe(file.length);
    expect(all.sort()).toEqual([...byTicker.keys()].sort());
    expect(listed.length - hidden.length + hidden.length + others(id).length).toBe(file.length);
    for (const o of others(id)) expect(o.why, o.stock.ticker).not.toBe('');
  });

  it('ทุกหุ้นทุกคอลัมน์ (รวมตัวที่ซ่อนและ "อีก N ตัว") ต่าง 0 · ADTV = ค่าเฉลี่ย 50 วันจาก market_stage', () => {
    for (const d of [doc(id, listed), doc(id, others(id).map(o => o.stock))]) {
      for (const tr of d.querySelectorAll('tbody tr')) {
        const t = tr.getAttribute('data-row')!, r = byTicker.get(t)!;
        const want: Record<string, string> = id === 'kell' ? {
          signal: String(r.Signal), emaval: fix(r.EMA10, 2), dist: fix(r['Dist_EMA10_%'], 1, '%'),
        } : {
          high52: fix(r['52W_High'], 2) + fix(r['52W_Low'], 2), from52: fix(r['%_From_52W_High'], 1, '%'),
          pe: new DOMParser().parseFromString(renderToStaticMarkup(createElement('b', null, formatPE(num(r.PE_Ratio)))), 'text/html').body.textContent!,
          roe: num(r.ROE) == null ? '—' : `${((r.ROE as number) * 100).toFixed(1)}%`, np: fix(r.Profit_Growth_YoY, 1, '%'),
          mcap: r.Market_Cap ? ((r.Market_Cap as number) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—',
        };
        want.days = String(days[id]?.[t] ?? '—');
        want.rs = String(rs.get(t) ?? '—');
        want.adtv = adtv.get(t) == null ? '—' : adtv.get(t)!.toFixed(0);
        for (const [k, v] of Object.entries(want)) expect(cell(d, t, k), `${t} ${k}`).toBe(flat(v));
        expect(cell(d, t, 'chg').startsWith(fix(r.Price, 2)), `${t} price`).toBe(true);
        const row = tables[id]!.rows[t] as Record<string, unknown>;
        for (const [k, v] of Object.entries(r)) expect(row[k], `${t} ${k}`).toEqual(v); // ค่าใน CSV = ค่าในไฟล์ (ครบทุกคอลัมน์เดิม)
      }
    }
  });

  it('ลำดับเริ่มต้นของตาราง', () => {
    const values = sortRows(listed, defaultSort(id), valueOf(id, defaultSort(id).sort)).map(r => {
      const x = byTicker.get(r.ticker)!;
      return id === 'kell' ? Math.abs(x['Dist_EMA10_%'] as number) : r.rs!;
    });
    expect(values).toEqual([...values].sort((a, b) => (id === 'kell' ? a - b : b - a)));
  });
});

describe('Kell / CAN SLIM: เลขบนการ์ด ลิงก์ และ CSV', () => {
  it('เลขบนการ์ด Overview = เลขบนปุ่ม (ตัวกรองเริ่มต้น)', () => {
    expect(kellButtonCount()).toBe(rowsFor('kell').filter(r => inMinAdtv(r.adtv, DEFAULT_MIN_ADTV_MB)).length);
  });
  it('เหตุที่ไม่ขึ้นปุ่ม', () => {
    expect(listableWhy({ price: 1.99 })).toBe('ราคา 1.99 ต่ำกว่า 2 บาท');
    expect(listableWhy({ isFund: true, price: 10 })).toBe('กองทุน / REIT');
    expect(listableWhy(undefined)).toBe('ไม่มีในข้อมูลหุ้นหลัก');
    expect(listableWhy({ price: 2 })).toBe('');
  });
  it('หน้าเดิมชี้ไปตารางใหม่ · CSV ชื่อไฟล์เดิม และ ADTV 5 วันของ Kell บอกชัด', () => {
    expect(currentHref('/kell')).toBe(tableHref('kell'));
    expect(tableHref('kell')).toBe('/scanner?strategy=kell&view=table');
    expect(currentHref('/oneil')).toBe('/scanner?strategy=oneil&view=table');
    expect(FORMULA_SPECS.kell.file).toBe('kell_emac.csv');
    expect(FORMULA_SPECS.kell.csvNames).toEqual({ 'ADTV(MB)': 'ADTV_5d(MB)' });
    expect(FORMULA_SPECS.oneil.file).toBe('oneil_canslim.csv');
  });
});

describe('CAN SLIM ที่สแกนไม่เจอเลย', () => {
  it.each(['', '&view=table'])('บอกว่า "วันนี้ไม่มีหุ้นผ่าน" ไม่ใช่ตารางว่าง%s', extra => {
    url.query = `strategy=oneil${extra}`;
    const empty = { ...data, rows: data.rows.map(r => ({ ...r, keys: r.keys.filter(k => k !== 'oneil') })), tables: { ...tables, oneil: { ...tables.oneil!, rows: {}, others: [] } } };
    const html = renderToStaticMarkup(createElement(ScanPage, { data: empty }));
    expect(html).toContain('วันนี้ไม่มีหุ้นผ่าน');
    expect(html).not.toContain('data-testid="lk-table"');
    url.query = '';
  });
});
