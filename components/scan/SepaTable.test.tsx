// @vitest-environment jsdom
// ตาราง SEPA / VCP ใน /scanner (แทนหน้า /sepa) ต้องตรงกับไฟล์ข้อมูลทุกหุ้นทุกคอลัมน์ (data/scans จริง · ไม่มีราคาสด)
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import sepaFile from '@/data/scans/sepa.json';
import marketStage from '@/data/scans/market_stage.json';
import scanDays from '@/data/scans/scan_days.json';
import { sepaButtonTickers } from '@/lib/buttonCounts';
import { sepaCompositeScore } from '@/lib/compositeScore';
import { currentHref, tableHref } from '@/lib/formulaTable';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from '@/lib/liquidity';
import { pct } from '@/lib/strategyData/pct';
import { loadScanPage } from '@/lib/scanPagesData';
import { defaultSort, sortRows, sortValue, type SortKey } from '@/lib/scanSort';
import { sepaCsv, TREND_TEMPLATE } from '@/lib/sepaColumns';
import { fmtOrDash, isVolumeDry, tierOf, vcpFootprint, type SepaTierFields } from '@/lib/sepaTier';
import FormulaTable from './FormulaTable';
import ScanPage from './ScanPage';

const url = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), usePathname: () => '/scanner', useRouter: () => ({ push: () => {}, replace: () => {} }) }));

type Row = Record<string, unknown> & SepaTierFields & { Ticker: string };
const data = loadScanPage('scanner'), t = data.tables!.sepa!;
const file = sepaFile as unknown as Row[], byTicker = new Map(file.map(r => [r.Ticker, r]));
const listed = data.rows.filter(r => r.keys.includes('sepa')), others = t.others!;
const shown = listed.filter(r => inMinAdtv(r.adtv, DEFAULT_MIN_ADTV_MB));
const num = (v: unknown) => (typeof v === 'number' ? v : null);
const flat = (v: unknown) => String(v ?? '').replace(/[\s·]/g, '');
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const table = (list: typeof data.rows, rows = t) => parse(renderToStaticMarkup(createElement(FormulaTable, {
  id: 'sepa', data: rows, list, saved: new Set<string>(), live: r => ({ price: r.price, chg: r.chg, faded: false, title: '', real: null }),
  sort: defaultSort('sepa'), onSort: () => {}, onOpen: () => {}, onHistory: () => {}, sortMenu: null,
})));
const page = (query: string) => { url.query = query; return parse(renderToStaticMarkup(createElement(ScanPage, { data }))); };
const tickersIn = (d: Document) => [...d.querySelectorAll('tbody tr[data-row]')].map(tr => tr.getAttribute('data-row')!);
const days = (scanDays as unknown as Record<string, Record<string, number>>).sepa;
const adtv = new Map((marketStage as unknown as Row[]).map(r => [r.Ticker, num(r['ADTV(MB)'])]));

describe('ตาราง SEPA เทียบ sepa.json', () => {
  it('ปุ่ม + ซ่อน + อีก N ตัว = จำนวนในไฟล์ · ไม่ซ้ำ ไม่ขาด', () => {
    const all = [...listed.map(r => r.ticker), ...others.map(o => o.stock.ticker)];
    expect(all.sort()).toEqual([...byTicker.keys()].sort());
    expect(shown.length + (listed.length - shown.length) + others.length).toBe(file.length);
    for (const o of others) expect(o.why, o.stock.ticker).not.toBe('');
  });

  it('ทุกหุ้นทุกคอลัมน์ (รวมตัวที่ซ่อนและ "อีก N ตัว") ต่าง 0', () => {
    let checked = 0;
    for (const tr of table([...listed, ...others.map(o => o.stock)]).querySelectorAll('tbody tr')) {
      const ticker = tr.getAttribute('data-row')!, f = byTicker.get(ticker)!;
      const c = (k: string) => flat(tr.querySelector(`td[data-col="${k}"]`)?.textContent);
      const fromHigh = pct(f['%_From_High']);
      expect(c('chg'), ticker).toContain((f.Price as number).toFixed(2));
      expect(c('days'), ticker).toBe(String(days[ticker] ?? '—'));
      expect(c('rs'), ticker).toBe(String(f.RS_Rating));
      expect(c('from52'), ticker).toBe(flat(fmtOrDash(fromHigh, 1, '%')));
      expect(c('high52'), ticker).toBe(fmtOrDash(f['52W_High']));
      expect(c('sma50'), ticker).toBe(fmtOrDash(f.SMA_50));
      expect(c('sma200'), ticker).toBe(fmtOrDash(f.SMA_200));
      expect(c('vcp'), ticker).toBe(flat(`${vcpFootprint(f) ?? '—'}${vcpFootprint(f) && isVolumeDry(f) ? '✓ วอลุ่มแห้ง' : ''}`));
      expect(c('topivot'), ticker).toBe(flat(fmtOrDash(f.VCP_ToPivot, 1, '%')));
      expect(c('score'), ticker).toBe(String(Math.round(sepaCompositeScore({ RS_Rating: f.RS_Rating as number, Fundamental_Pass: f.Fundamental_Pass as boolean | null, '%_From_High': fromHigh as number }).total)));
      expect(c('adtv').replace('*', ''), ticker).toBe(adtv.get(ticker)?.toFixed(1) ?? '—');
      expect(tr.textContent!.includes('F+'), ticker).toBe(f.Fundamental_Pass === true);
      expect(tr.textContent, ticker).not.toContain(`/${TREND_TEMPLATE.length}ผ่าน`);
      checked++;
    }
    expect(checked).toBe(file.length);
  });

  it('เรียงเริ่มต้น RS มาก→น้อย · RS เท่ากันใช้คะแนนรวม · เรียงตาม 52W High / Pivot / Days ได้', () => {
    const sorted = (k: SortKey, dir: 'asc' | 'desc') => sortRows(shown, { sort: k, dir }, (r, i) => sortValue('scanner', 'sepa', k, r, i, { price: r.price, chg: r.chg }, t.rows[r.ticker] as never));
    const d = defaultSort('sepa');
    expect(d).toEqual({ sort: 'rs', dir: 'desc' });
    const rs = sorted('rs', 'desc').map(r => (t.rows[r.ticker] as Row).RS_Rating as number);
    expect(rs).toEqual([...rs].sort((a, b) => b - a));
    for (const [k, field, dir] of [['from52', '%_From_High', 'desc'], ['topivot', 'VCP_ToPivot', 'asc'], ['days', 'days', 'desc']] as const) {
      const got = sorted(k, dir).map(r => num((t.rows[r.ticker] as Row)[field])).filter((x): x is number => x != null);
      expect(got, k).toEqual([...got].sort((a, b) => (dir === 'asc' ? a - b : b - a)));
    }
  });

  it('ผ่านไม่ครบ 8 ข้อ ขึ้น "ผ่าน 7/8" ที่ชื่อหุ้น พร้อมข้อที่ไม่ผ่าน', () => {
    const one = listed[0].ticker;
    const rows = { ...t, rows: { ...t.rows, [one]: { ...(t.rows[one] as Row), T4_SMA200_Trending_Up: false } } };
    const tr = table([listed[0]], rows).querySelector('tbody tr')!;
    expect(tr.textContent).toContain('ผ่าน 7/8');
    expect(tr.querySelector('[title^="ไม่ผ่าน:"]')!.getAttribute('title')).toContain('T4');
  });

  it('ไม่มีข้อมูลงบ: คะแนนใช้สูตรคนละน้ำหนัก และ tooltip บอกว่าเทียบกันตรงๆ ไม่ได้ · ไม่มี F+', () => {
    const r = listed.find(x => byTicker.get(x.ticker)!.Fundamental_Pass == null)!;
    const tr = table([r]).querySelector('tbody tr')!;
    expect(tr.querySelector('td[data-col="score"] [title]')!.getAttribute('title')).toContain('เทียบกับตัวที่มีงบตรงๆ ไม่ได้');
    expect(tr.textContent).not.toContain('F+');
  });

  it('CSV มีทุกคอลัมน์ของไฟล์ รวม T1–T8 แล้วต่อ Tier, VCP_Footprint, VCP_ToPivot', () => {
    for (const f of file) {
      const csv = sepaCsv(t.rows[f.Ticker]);
      expect(Object.keys(csv).sort(), f.Ticker).toEqual([...new Set([...Object.keys(f), 'Tier', 'VCP_Footprint', 'VCP_ToPivot'])].sort());
      for (const [key] of TREND_TEMPLATE) expect(csv[key]).toBe(f[key]);
      expect(csv.Tier).toBe(tierOf(f));
      expect(csv.Price).toBe(f.Price);
    }
  });
});

describe('หน้า /scanner ปุ่ม SEPA และ VCP', () => {
  it('จำนวนบนปุ่ม = การ์ด Overview · ?fund=1 กรองเฉพาะงบผ่าน และไม่ติดไปปุ่มอื่น', () => {
    expect([...sepaButtonTickers()].sort()).toEqual(shown.map(r => r.ticker).sort());
    const all = page('strategy=sepa&view=table');
    expect(tickersIn(all).length).toBe(shown.length);
    const passed = shown.filter(r => byTicker.get(r.ticker)!.Fundamental_Pass === true);
    expect(all.querySelector('[data-lk="fund"]')!.textContent).toBe(`งบผ่าน (F+) ${passed.length}`);
    expect(tickersIn(page('strategy=sepa&view=table&fund=1')).sort()).toEqual(passed.map(r => r.ticker).sort());
    expect(page('strategy=vcp&view=table&fund=1').querySelector('[data-lk="fund"]')).toBeNull();
  });

  it('ตาราง VCP มีรูปแบบ / วอลุ่มแห้ง / จาก 52W High ครบทุกแถว และมีลิงก์ตรวจรูปแบบ', () => {
    const d = page('strategy=vcp&view=table&adtv=0');
    const rows = [...d.querySelectorAll('tbody tr[data-row]')];
    expect(rows.length).toBe(data.rows.filter(r => r.keys.includes('vcp')).length);
    for (const tr of rows) {
      const f = byTicker.get(tr.getAttribute('data-row')!)!;
      expect(flat(tr.querySelector('td[data-col="vcp"]')!.textContent)).toContain(flat(vcpFootprint(f) ?? '—'));
      expect(flat(tr.querySelector('td[data-col="from52"]')!.textContent)).toBe(flat(fmtOrDash(pct(f['%_From_High']), 1, '%')));
    }
    if (rows.length) expect(d.body.textContent).toContain('จุดเข้า');
    expect(d.querySelector('a[href="/vcp-review"]')).not.toBeNull();
  });

  it('ลิงก์ /sepa เดิมไปตารางใหม่', async () => {
    expect(tableHref('sepa')).toBe('/scanner?strategy=sepa&view=table');
    expect(currentHref('/sepa')).toBe(tableHref('sepa'));
    const config = (await import('@/next.config')).default;
    expect(await config.redirects!()).toContainEqual({ source: '/sepa', destination: tableHref('sepa'), permanent: false });
  });
});
