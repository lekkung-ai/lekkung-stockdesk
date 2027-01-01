// @vitest-environment jsdom
// ตารางสูตรใน /scan-desk ต้องตรงกับไฟล์ข้อมูลทุกหุ้นทุกคอลัมน์ (data/scans จริง · ไม่มีราคาสด)
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import breakoutDiff from '@/data/scans/breakout_diff.json';
import breakoutFile from '@/data/scans/breakout.json';
import daytradeFile from '@/data/scans/lekkung_daytrade.json';
import daytradeDiff from '@/data/scans/lekkung_daytrade_diff.json';
import lekkungFile from '@/data/scans/lekkung.json';
import marketStage from '@/data/scans/market_stage.json';
import scanDays from '@/data/scans/scan_days.json';
import { breakoutButtonCount } from '@/lib/buttonCounts';
import type { BoRow } from '@/lib/breakoutColumns';
import { formatPE } from '@/components/StrategyTable';
import type { TableId } from '@/lib/formulaTable';
import { fyShort, quarterShort } from '@/lib/growthPeriod';
import { adtvText, avgAdtvMap, ema10Diff, lowLiquidity, mcapText, npText, revText, roeText, withAvgAdtv, type LkRow } from '@/lib/lekkungColumns';
import type { DtRow } from '@/lib/lekkungDaytradeColumns';
import { loadScanPage } from '@/lib/scanPagesData';
import { listOf, pickCount, poolOf, viewFromUrl } from '@/lib/scannerView';
import { defaultSort, isServerOrder, SORT_KEYS, sortRows, sortValue, type SortKey } from '@/lib/scanSort';
import FormulaTable from './FormulaTable';
import { FORMULA_SPECS } from './formulaTables';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => '/scan-desk', useRouter: () => ({ push: () => {}, replace: () => {} }) }));

const data = loadScanPage('desk'), tables = data.tables as Required<NonNullable<typeof data.tables>>;
const lk = tables.lekkung as { rows: Record<string, LkRow> } & typeof tables.lekkung;
const dt = tables.lekkung_daytrade.rows as Record<string, DtRow>;
const rowsFor = (id: TableId) => data.rows.filter(r => r.keys.includes(id));
const rows = rowsFor('lekkung');
const byTicker = Object.fromEntries(data.rows.map(r => [r.ticker, r]));
const ordered = (id: TableId, k: SortKey, dir: 'asc' | 'desc') => sortRows(rowsFor(id), { sort: k, dir }, (r, i) => sortValue('desk', id, k, r, i, { price: r.price, chg: r.chg }, tables[id].rows[r.ticker] as LkRow));
const table = (id: TableId) => new DOMParser().parseFromString(renderToStaticMarkup(createElement(FormulaTable, {
  id, data: tables[id], list: ordered(id, defaultSort(id).sort, defaultSort(id).dir), saved: new Set<string>(), live: r => ({ price: r.price, chg: r.chg, faded: false, title: '', real: null }),
  sort: defaultSort(id), onSort: () => {}, onOpen: () => {}, onHistory: () => {}, sortMenu: null,
})), 'text/html');
const flat = (v: unknown) => String(v ?? '').replace(/[\s·]/g, '');
const cellText = (doc: Document, t: string, k: string) => flat(doc.querySelector(`tbody tr[data-row="${t}"] td[data-col="${k}"]`)?.textContent);
const n2 = (v: number | null, nd = 2) => (v == null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: nd, maximumFractionDigits: nd }));
const peCell = (v: number | null | undefined) => new DOMParser().parseFromString(renderToStaticMarkup(createElement('b', null, formatPE(v))), 'text/html').body.textContent!;
const signedPct = (v: number | null, nd: number) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(nd)}%`);
const days = scanDays as unknown as Record<string, Record<string, number>>;
const avg = new Map((marketStage as unknown as Record<string, unknown>[]).map(r => [r.Ticker as string, r['ADTV(MB)'] as number]));

describe('ตาราง Lekkung Daytrade เทียบ lekkung_daytrade.json', () => {
  const file = daytradeFile.data as unknown as DtRow[];
  const doc = table('lekkung_daytrade');
  const RATING = (v: number) => (v > 0.5 ? 'Strong Buy' : v >= 0.1 ? 'Buy' : v > -0.1 ? 'Neutral' : v >= -0.5 ? 'Sell' : 'Strong Sell');
  const ANALYST: Record<string, string> = { StrongBuy: 'Strong Buy', Buy: 'Buy', Neutral: 'Neutral', Sell: 'Sell', StrongSell: 'Strong Sell' };

  it('หุ้นครบตามไฟล์ เรียง % วันนี้ มาก→น้อย · เข้าใหม่ตาม diff', () => {
    const list = [...doc.querySelectorAll('tbody tr')].map(tr => tr.getAttribute('data-row')!);
    expect([...list].sort()).toEqual(file.map(r => r.Ticker).sort());
    expect(list).toEqual([...file].sort((a, b) => (b.Change_Pct ?? -Infinity) - (a.Change_Pct ?? -Infinity)).map(r => r.Ticker));
    expect(list.filter(t => cellText(doc, t, 'name').includes('NEW')).sort()).toEqual([...daytradeDiff.newTickers].sort());
  });
  it('ทุกหุ้นทุกคอลัมน์ ต่าง 0', () => {
    for (const r of file) {
      const want: Record<string, string> = {
        days: String(days.lekkung_daytrade[r.Ticker] ?? '—'),
        vol: r.Volume == null ? '—' : r.Volume.toLocaleString('en-US', { maximumFractionDigits: 0 }),
        relvol: r.Rel_Volume == null ? '—' : `${r.Rel_Volume.toFixed(2)}x`,
        tech: r.Tech_Rating == null ? '—' : RATING(r.Tech_Rating) + r.Tech_Rating.toFixed(2),
        rsi: n2(r.RSI7, 1), adx: n2(r.ADX, 1), ema200: signedPct(r.Pct_Above_EMA200, 1),
        mcap: r.Market_Cap == null ? '—' : Math.round(r.Market_Cap / 1e6).toLocaleString('en-US'),
        pe: peCell(r.PE_Ratio), eps: n2(r.EPS_TTM), epsg: signedPct(r.EPS_Growth_YoY, 1),
        div: r.Div_Yield == null ? '—' : `${r.Div_Yield.toFixed(2)}%`,
        analyst: ANALYST[r.Analyst_Rating ?? ''] ?? '—',
      };
      for (const [k, v] of Object.entries(want)) expect(cellText(doc, r.Ticker, k), `${r.Ticker} ${k}`).toBe(flat(v));
      // ปัดจากค่าเดียวกับที่เว็บใช้ · ค่านั้นต่างจากไฟล์สแกนได้ไม่เกินเศษของการปัด 2 ตำแหน่ง (0.005)
      const chg = byTicker[r.Ticker].chg;
      expect(cellText(doc, r.Ticker, 'chg').replace('−', '-'), `${r.Ticker} chg`).toContain(signedPct(chg, 2));
      if (r.Change_Pct != null && chg != null) expect(Math.abs(chg - r.Change_Pct), `${r.Ticker} chg`).toBeLessThan(0.0051);
      const row = dt[r.Ticker];
      for (const [k, v] of Object.entries(r)) expect(row[k as keyof DtRow], `${r.Ticker} ${k}`).toEqual(v); // ค่าใน CSV = ค่าในไฟล์
    }
    expect(tables.lekkung_daytrade.universe).toBe(daytradeFile.universe_count);
    expect(tables.lekkung_daytrade.generatedAt).toBe(daytradeFile.generated_at);
  });
  it('แถบ "ตัวเลขอื่น" มีคอลัมน์ที่ซ่อนบนจอแคบครบ (RSI, ADX, EPS, Analyst)', () => {
    const facts = FORMULA_SPECS.lekkung_daytrade.facts(dt[file[0].Ticker]).map(f => f[0]);
    expect(facts).toEqual(expect.arrayContaining(['RSI(7)', 'ADX (14)', 'EPS (TTM)', 'Analyst Rating']));
  });
});

describe('ตาราง Breakout เทียบ breakout.json', () => {
  const file = breakoutFile as unknown as Record<string, unknown>[];
  const bo = tables.breakout.rows as Record<string, BoRow>;
  const on = rowsFor('breakout'), others = tables.breakout.others!;
  const num = (v: unknown) => parseFloat(String(v));
  const inTable = (list: typeof on) => new DOMParser().parseFromString(renderToStaticMarkup(createElement(FormulaTable, {
    id: 'breakout', data: tables.breakout, list, saved: new Set<string>(), live: r => ({ price: r.price, chg: r.chg, faded: false, title: '', real: null }),
    sort: defaultSort('breakout'), onSort: () => {}, onOpen: () => {}, onHistory: () => {}, sortMenu: null,
  })), 'text/html');
  const docs = [inTable(on), inTable(others.map(o => o.stock))];

  it('ปุ่ม + "อีก N ตัว" + ที่ซ่อนเพราะสภาพคล่อง = จำนวนในไฟล์ · การ์ด Overview = เลขบนปุ่ม', () => {
    const v = viewFromUrl('desk', new URLSearchParams('filter=breakout'), data.rows, data.picks.map(p => p.key));
    const button = pickCount(poolOf(data.rows, v, new Set()), 'breakout'), hidden = on.length - button;
    expect(button + hidden + others.length).toBe(file.length);
    expect(listOf(data.rows, v, new Set()).length).toBe(button);
    expect([...on.map(r => r.ticker), ...others.map(o => o.stock.ticker)].sort()).toEqual(file.map(r => r.Ticker).sort());
    expect(breakoutButtonCount()).toBe(button);
    expect(tables.breakout.dropped).toBe(breakoutDiff.droppedTickers.length);
  });
  it('เหตุผล "ไม่ขึ้นเพราะ" มีทุกตัวและตรงกับเกณฑ์', () => {
    for (const o of others) {
      const r = file.find(x => x.Ticker === o.stock.ticker)!;
      expect(o.why, o.stock.ticker).not.toBe('');
      expect(o.why.includes('กรอบกว้าง'), o.stock.ticker).toBe(num(r.Box_Width) > 20);
      expect(o.why.includes('ต่ำกว่า 2 บาท'), o.stock.ticker).toBe(o.stock.price != null && o.stock.price < 2);
    }
  });
  it('ทุกหุ้นทุกคอลัมน์ทั้ง 2 ตาราง ต่าง 0 · เรียง % To Break น้อย→มาก', () => {
    for (const doc of docs) {
      const g = [...doc.querySelectorAll('tbody tr')].map(tr => bo[tr.getAttribute('data-row')!].box.away!);
      expect(g.length).toBeGreaterThan(0);
    }
    const sorted = sortRows(on, defaultSort('breakout'), (r, i) => sortValue('desk', 'breakout', 'tobreak', r, i, { price: r.price, chg: r.chg }, bo[r.ticker])).map(r => bo[r.ticker].box.away!);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    for (const r of file) {
      const t = r.Ticker as string, doc = docs.find(d => d.querySelector(`tbody tr[data-row="${t}"]`))!;
      // ขอบบนจริงบนกราฟถ้าไฟล์มี · ไม่มี = ราคาปรับปันผล + ≈
      const real = r.Box_High_Real as number | null | undefined, close = r.Price as number;
      const to = real ? Math.round((real - close) / real * 1e4) / 100 : num(r.To_Break), box = num(r.Box_Width), sma = r.SMA150_Chg as number;
      const want: Record<string, string> = {
        days: String(days.breakout?.[t] ?? '—'), breakprice: real ? real.toFixed(2) : `≈ ${(r['Box_High(Break)'] as number).toFixed(2)}`,
        tobreak: `${to >= 0 ? '+' : ''}${to.toFixed(1)}%`, boxwidth: `${box.toFixed(1)}%`,
        sma150: `${sma >= 0 ? '+' : ''}${sma.toFixed(2)}%`, adtv: (r['ADTV(MB)'] as number).toFixed(0),
      };
      for (const [k, v] of Object.entries(want)) expect(cellText(doc, t, k), `${t} ${k}`).toBe(flat(v));
      expect(doc.querySelector(`tbody tr[data-row="${t}"] [data-v="price"]`)!.textContent, `${t} price`).toBe(n2(r.Price as number));
      expect(cellText(doc, t, 'name').includes('BROKE'), `${t} BROKE`).toBe(to <= 0);
      expect(cellText(doc, t, 'name').includes('NEW'), `${t} NEW`).toBe((breakoutDiff.newTickers as string[]).includes(t));
      for (const [k, v] of Object.entries(r)) expect(bo[t][k as keyof BoRow], `${t} ${k}`).toEqual(k === 'To_Break' || k === 'Box_Width' ? num(v) : v); // ค่าใน CSV = ค่าในไฟล์
    }
    expect(docs[0].querySelectorAll('tbody tr').length).toBe(on.length);
  });
  it('เรียงได้ทุกคอลัมน์ 2 ทิศ · ค่าว่างท้าย', () => {
    for (const k of SORT_KEYS) for (const dir of ['asc', 'desc'] as const) {
      if (isServerOrder({ sort: k, dir })) continue;
      const list = sortRows(on, { sort: k, dir }, (r, i) => sortValue('desk', 'breakout', k, r, i, { price: r.price, chg: r.chg }, bo[r.ticker]));
      const values = list.map((r, i) => sortValue('desk', 'breakout', k, r, i, { price: r.price, chg: r.chg }, bo[r.ticker]));
      const have = values.filter(x => x != null);
      expect(values.slice(0, have.length), `${k} ${dir}`).toEqual(have);
      expect(have, `${k} ${dir}`).toEqual([...have].sort((a, b) => (typeof a === 'string' ? a.localeCompare(b as string) : (a as number) - (b as number)) * (dir === 'asc' ? 1 : -1)));
    }
  });
});

describe('ตาราง Lekkung Growth เทียบ lekkung.json', () => {
  const file = lekkungFile as unknown as LkRow[];
  const doc = table('lekkung');
  it('หุ้นครบตามไฟล์ เรียงกำไรโต มาก→น้อย', () => {
    const list = [...doc.querySelectorAll('tbody tr')].map(tr => tr.getAttribute('data-row')!);
    expect([...list].sort()).toEqual(file.map(r => r.Ticker).sort());
    const g = list.map(t => lk.rows[t].NetProfit_Growth_QoQY ?? -Infinity);
    expect(g).toEqual([...g].sort((a, b) => b - a));
  });
  it('ทุกหุ้นทุกคอลัมน์ ต่าง 0', () => {
    for (const r of file) {
      const s = { ...r, ADTV_MB: avg.get(r.Ticker) ?? null } as LkRow, e = ema10Diff(s);
      const want: Record<string, string> = {
        days: String(days.lekkung[r.Ticker] ?? '—'), pe: peCell(s.PE_Ratio), roe: roeText(s),
        rev: revText(s) + (fyShort(s.Rev_Growth_Period_End) ?? ''), np: npText(s) + (quarterShort(s.Growth_Quarter_End) ?? ''),
        high52: (s['52W_High']?.toFixed(2) || '-') + (s['52W_Low']?.toFixed(2) || '-'), ema10: e ? e.bahtText + e.pctText : '—',
        mcap: mcapText(s), adtv: adtvText(s) + (lowLiquidity(s) ? ' ⚠️' : ''),
      };
      for (const [k, v] of Object.entries(want)) expect(cellText(doc, r.Ticker, k), `${r.Ticker} ${k}`).toBe(flat(v));
      expect(doc.querySelector(`tbody tr[data-row="${r.Ticker}"] [data-v="price"]`)!.textContent, `${r.Ticker} price`).toBe(n2(r.Close));
      for (const [k, v] of Object.entries(r)) if (k !== 'ADTV_MB') expect(lk.rows[r.Ticker][k as keyof LkRow], `${r.Ticker} ${k}`).toEqual(v);
    }
  });
  it('ADTV = ค่าเฉลี่ย 50 วันของ market_stage ทั้ง 2 หน้า (ไม่ใช่ยอดวันเดียวใน lekkung.json)', () => {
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
  it.each(['lekkung', 'lekkung_daytrade'] as const)('%s: เรียงได้ทุกคอลัมน์ 2 ทิศ · ค่าว่างท้าย', id => {
    for (const k of SORT_KEYS) for (const dir of ['asc', 'desc'] as const) {
      if (isServerOrder({ sort: k, dir })) continue;
      const values = ordered(id, k, dir).map((r, i) => sortValue('desk', id, k, r, i, { price: r.price, chg: r.chg }, tables[id].rows[r.ticker] as LkRow));
      const have = values.filter(v => v != null);
      expect(values.slice(0, have.length), `${k} ${dir}`).toEqual(have);
      expect(have, `${k} ${dir}`).toEqual([...have].sort((a, b) => (typeof a === 'string' ? a.localeCompare(b as string) : (a as number) - (b as number)) * (dir === 'asc' ? 1 : -1)));
    }
  });
});
