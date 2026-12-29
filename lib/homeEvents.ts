// หน้าแรก: "กำลังจะขึ้นเครื่องหมาย" + "ข่าวบริษัทที่ควรรู้" — ฟังก์ชันล้วน ไม่มี I/O · จาก news_flags.json (ไม่ใช้ AI)
import { tradingDaysBack, type CapitalCardRow } from './capitalCalc';
import { flagsFor, type NewsFlagsFile } from './newsFlags';

export const HOME_ROWS = 5;
export const NEWS_BACK_TRADING_DAYS = 3;

/** +1.23 / −0.01 · ปัดแล้วเป็นศูนย์ = ไม่มีเครื่องหมาย */
export function signedNum(n: number, digits = 2): string {
  const s = Math.abs(n).toFixed(digits);
  return Number(s) === 0 ? s : `${n > 0 ? '+' : '−'}${s}`;
}

// ─── เครื่องหมาย ───────────────────────────────────────────────────────────

export interface XdRow { ticker: string; kind: 'XD' | 'XR'; date: string; detail: string | null }

/** xd_soon ของหุ้นใน sector_map (ตัด DR / ETF ออก) */
export function xdRows(file: NewsFlagsFile | null, inMap: (t: string) => boolean): XdRow[] {
  const out: XdRow[] = [];
  for (const ticker of Object.keys(file?.flags ?? {})) {
    if (!inMap(ticker)) continue;
    for (const f of flagsFor(file, ticker)) {
      const kind = /^(XD|XR)\b/.exec(f.label)?.[1] as XdRow['kind'] | undefined;
      if (f.type !== 'xd_soon' || !kind || !f.date) continue;
      out.push({ ticker, kind, date: f.date, detail: f.title?.split(' · ').slice(1).join(' · ') || null });
    }
  }
  return out;
}

export type MarkRow =
  | { id: string; ticker: string; date: string; capital: CapitalCardRow; xd: null }
  | { id: string; ticker: string; date: string; capital: null; xd: XdRow };

/** XR / XW / หุ้นเพิ่มทุน + XD เรียงวันใกล้สุดก่อน · XR ตัวเดียววันเดียวกันที่มีทั้ง 2 แหล่ง = แถวเดียว (ของแหล่งแรก) */
export function mergeMarks(capital: CapitalCardRow[], xd: XdRow[], today: string): MarkRow[] {
  const have = new Set(capital.map(r => `${r.kind}:${r.ticker}:${r.date}`));
  const rows: MarkRow[] = capital.map(r => ({ id: r.id, ticker: r.ticker, date: r.date, capital: r, xd: null }));
  for (const x of xd) {
    const key = `${x.kind}:${x.ticker}:${x.date}`;
    if (x.date < today || have.has(key)) continue;
    have.add(key);
    rows.push({ id: key, ticker: x.ticker, date: x.date, capital: null, xd: x });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || Number(!!b.capital?.warn) - Number(!!a.capital?.warn) || a.ticker.localeCompare(b.ticker));
}

// ─── ข่าวบริษัท ─────────────────────────────────────────────────────────────

const NEWS_TYPES = new Set(['mark', 'capital', 'mgmt', 'buyback']);
const DAILY_BUYBACK = 'รายงานผลการซื้อหุ้นคืน'; // รายงานประจำวันของโครงการที่ประกาศไปแล้ว
const STARTS_TRADING = 'เริ่มซื้อขายวันที่'; // อยู่ในช่องเครื่องหมายแล้ว

export interface CompanyNews { ticker: string; label: string; severity: string; title: string; link: string | null; date: string }

/** ข่าวไม่เกิน 3 วันทำการย้อนหลังจาก today · วันใหม่สุดก่อน แล้ว ADTV มาก → น้อย */
export function companyNews(file: NewsFlagsFile | null, o: { today: string; inMap: (t: string) => boolean; adtv: Record<string, number | undefined> }): CompanyNews[] {
  const out: CompanyNews[] = [];
  for (const ticker of Object.keys(file?.flags ?? {})) {
    if (!o.inMap(ticker)) continue;
    for (const f of flagsFor(file, ticker)) {
      if (!NEWS_TYPES.has(f.type) || !f.date || !f.title) continue;
      if (f.title.includes(STARTS_TRADING) || (f.type === 'buyback' && f.title.includes(DAILY_BUYBACK))) continue;
      out.push({ ticker, label: f.label, severity: f.severity, title: f.title, link: f.link, date: f.date });
    }
  }
  return recentNews(out, o.today).sort((a, b) => b.date.localeCompare(a.date) || (o.adtv[b.ticker] ?? -1) - (o.adtv[a.ticker] ?? -1) || a.ticker.localeCompare(b.ticker));
}

export function recentNews<T extends { date: string }>(rows: T[], today: string): T[] {
  const from = tradingDaysBack(today, NEWS_BACK_TRADING_DAYS);
  return rows.filter(r => r.date >= from && r.date <= today);
}
