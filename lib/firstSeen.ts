// "เจอครั้งแรก / เจอใหม่" ของหุ้นในหน้า /scanner และ /scan-desk: ทุกรอบที่ติดแต่ละสแกน เริ่มวันไหน ราคาเท่าไร — ฟังก์ชันล้วน
// sepa / kell / breakout / lekkung / oneil: วันเริ่มรอบมาจาก setupStarts ที่ Python ตัดสินแล้ว (*_history.json)
// Lekkung Daytrade: กฎเดิมของหน้านั้น (computeScanMarkers) · สูตร TradingView, VCP, RS-7, PPBP: splitSetups กฎเดียวกับ scripts/scan_setups.py
// ส่งลงหน้าเว็บเฉพาะผลต่อหุ้น ไม่ส่งไฟล์ history
import type { ScanHits } from './historySummary/scanHits';
import { isObj, num, rowsOf, str } from './quantScannerInputs';
import { LEKKUNG_ID, type DeskData } from './scanDesk';
import { computeScanMarkers, markersFromSetupStarts } from './scanMarkers';

/** หลุดครบเท่านี้วันสแกนติดกัน = จบรอบ (ค่าเดียวกับ SETUP_GAP_DAYS ใน scripts/scan_setups.py) */
export const SETUP_GAP_DAYS = 5;

export interface SeenRound {
  /** วันเริ่มรอบ */
  date: string;
  /** ราคาปิดวันนั้น · ไม่มี = null */
  price: number | null;
  /** จำนวนวันที่ติดในรอบนี้ */
  days: number;
}
export interface SeenInfo {
  /** เก่า → ใหม่ · ตัวสุดท้าย = รอบที่ติดอยู่ตอนนี้ */
  rounds: SeenRound[];
  /** รอบแรกติดตั้งแต่วันแรกที่เริ่มเก็บข้อมูล (ไม่รู้วันเจอครั้งแรกจริง) */
  since?: true;
  /** รอบปัจจุบันเริ่มก่อนช่วงที่ไฟล์เก็บวันที่ติดไว้ → จำนวนวันเป็นขั้นต่ำ */
  atLeast?: true;
}
export type SeenBySource = Record<string, Map<string, SeenInfo>>;
export const currentRound = (s: SeenInfo): SeenRound => s.rounds[s.rounds.length - 1];

/** พอร์ตของ split_setups: แบ่งวันที่ติดเป็นรอบ · calendar = วันที่สแกนนั้นมีข้อมูลจริง (เก่า → ใหม่) */
export function splitSetups(hitDates: string[], calendar: string[], gap = SETUP_GAP_DAYS): { start: string; hits: number }[] {
  const pos = new Map(calendar.map((d, i) => [d, i]));
  const hits = [...new Set(hitDates)].filter(d => pos.has(d)).sort();
  const out: { start: string; hits: number }[] = [];
  hits.forEach((d, i) => {
    if (i === 0 || pos.get(d)! - pos.get(hits[i - 1])! - 1 >= gap) out.push({ start: d, hits: 1 });
    else out[out.length - 1].hits++;
  });
  return out;
}

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const roundsFrom = (starts: string[], hits: string[], price: (d: string) => number | null): SeenRound[] =>
  starts.map((date, i) => ({ date, price: price(date), days: hits.filter(d => d >= date && (i === starts.length - 1 || d < starts[i + 1])).length }));

/** *_history.json ของหน้ากลยุทธ์ · firstDay = วันแรกที่มีข้อมูลสแกนนี้ · ใช้เฉพาะหุ้นที่ไฟล์บอกว่ายังติดในวันสแกน */
function fromHistory(raw: unknown, scanDate: string | null, firstDay: string | null, daytrade = false): Map<string, SeenInfo> {
  const out = new Map<string, SeenInfo>();
  const recs = isObj(raw) && Array.isArray(raw.tickers) ? rowsOf(raw.tickers) : [];
  const dataStart = daytrade ? recs.flatMap(r => strs(r.hitDates)).sort()[0] ?? null : firstDay;
  for (const r of recs) {
    const ticker = str(r.ticker), hitDates = strs(r.hitDates), closes = isObj(r.closeByDate) ? r.closeByDate : {};
    if (!ticker || !scanDate || hitDates.at(-1) !== scanDate) continue;
    const m = daytrade ? computeScanMarkers(hitDates) : markersFromSetupStarts({ setupStarts: strs(r.setupStarts), hitDates });
    if (!m.firstSeen) continue;
    const starts = [m.firstSeen, ...m.reentries];
    out.set(ticker, {
      rounds: roundsFrom(starts, hitDates, d => num(closes[d])),
      ...(m.firstSeen === dataStart ? { since: true as const } : {}),
      ...(starts[starts.length - 1] < hitDates[0] ? { atLeast: true as const } : {}),
    });
  }
  return out;
}

/** วันที่ติดดิบ → รอบ ด้วย splitSetups · calendar = วันที่สแกนนี้มีผล */
function fromDays(hits: string[], calendar: string[], price: (d: string) => number | null): SeenInfo {
  const starts = splitSetups(hits, calendar).map(r => r.start);
  return { rounds: roundsFrom(starts, hits, price), ...(starts[0] === calendar[0] ? { since: true as const } : {}) };
}

/** สูตรใน tv_scans_history.json + ผลวันนี้ของ tv_scans.json · ราคาวันแรกจาก closes ใน tv_scans.json */
function fromFormulas(raw: unknown, desk: DeskData): SeenBySource {
  const scans = isObj(raw) && isObj(raw.scans) ? raw.scans : {};
  const at = new Map(desk.dates.map((d, i) => [d, i]));
  const out: SeenBySource = {};
  for (const s of desk.scans) {
    if (!s.ok || s.id === LEKKUNG_ID) continue;
    const hist = isObj(scans[s.id]) ? scans[s.id] as Record<string, unknown> : {};
    const byDay = new Map(Object.entries(hist).flatMap(([d, x]) => (d < desk.tradeDate && isObj(x) ? [[d, new Set(strs(x.tickers))] as const] : [])));
    const now = desk.stocks.filter(x => x.scans.includes(s.id));
    byDay.set(desk.tradeDate, new Set(now.map(x => x.ticker)));
    const calendar = [...byDay.keys()].sort();
    out[s.id] = new Map(now.map(x => [x.ticker, fromDays(calendar.filter(d => byDay.get(d)!.has(x.ticker)), calendar, d => x.closes[at.get(d) ?? -1] ?? null)]));
  }
  return out;
}

/** หุ้นที่ติดวันนี้ (ticker → ราคาปิด) ของสแกนที่เก็บวันดิบไว้ใน scan_hits.json */
export type HitsToday = Record<string, Map<string, number | null>>;

const before = (h: ScanHits, day: string) => h.dates.filter(d => d < day);

function fromHits(h: ScanHits, today: Map<string, number | null>, scanDate: string): Map<string, SeenInfo> {
  const calendar = [...before(h, scanDate), scanDate];
  return new Map([...today].map(([t, close]) => {
    const rows = (h.hits.get(t) ?? []).filter(x => x.date < scanDate), price = new Map([...rows.map(x => [x.date, x.price] as const), [scanDate, close] as const]);
    return [t, fromDays([...rows.map(x => x.date), scanDate], calendar, d => price.get(d) ?? null)];
  }));
}

/** ติดวันนี้แต่ไม่ติดในวันทำการก่อนหน้าที่สแกนนี้มีผล · ไม่มีวันให้เทียบ = null */
export function newFromHits(h: ScanHits | undefined, today: Map<string, number | null>, scanDate: string | null): Set<string> | null {
  const prev = h && scanDate ? before(h, scanDate).at(-1) : null;
  return h && prev ? new Set([...today.keys()].filter(t => !h.hits.get(t)?.some(x => x.date === prev))) : null;
}

export interface SeenRaw { sepa: unknown; kell: unknown; breakout: unknown; lekkung: unknown; oneil: unknown; daytrade: unknown; formulas: unknown; reportCard: unknown }

/** สแกนที่ไม่มีข้อมูลวันที่เจอเลย (ไฟล์หาย) = ไม่มี key → หน้าบอกว่ายังไม่มีข้อมูล */
export function buildSeen(raw: SeenRaw, desk: DeskData | null, scanDate: string | null, hits: Record<string, ScanHits> = {}, today: HitsToday = {}): SeenBySource {
  // วันแรกที่มีข้อมูลของแต่ละสแกน = scan_range.first_date ใน report_card.json
  const scans = isObj(raw.reportCard) && isObj(raw.reportCard.scans) ? raw.reportCard.scans : {};
  const start = (k: string) => { const s = scans[k]; return isObj(s) && isObj(s.scan_range) ? str(s.scan_range.first_date) : null; };
  return {
    sepa: fromHistory(raw.sepa, scanDate, start('sepa')),
    kell: fromHistory(raw.kell, scanDate, start('kell')),
    breakout: fromHistory(raw.breakout, scanDate, start('breakout')),
    lekkung: fromHistory(raw.lekkung, scanDate, start('lekkung_growth')),
    oneil: fromHistory(raw.oneil, scanDate, start('oneil')),
    [LEKKUNG_ID]: fromHistory(raw.daytrade, desk?.tradeDate ?? null, null, true),
    ...(desk ? fromFormulas(raw.formulas, desk) : {}),
    ...Object.fromEntries(Object.entries(today).flatMap(([id, t]) => (scanDate && hits[id] ? [[id, fromHits(hits[id], t, scanDate)]] : []))),
  };
}

/** จุดเจอที่จะแสดง: เลือกปุ่มใดอยู่ = ตัวนั้น · "ทั้งหมด" / "ติด 2 สูตรขึ้นไป" = ตัวที่ติดต่อเนื่องมานานสุด (ไม่มีข้อมูลเลย = ตัวแรก info null) */
export function pickSeen(seen: Record<string, SeenInfo>, keys: string[], sel: string): { key: string; info: SeenInfo | null } | null {
  if (keys.includes(sel)) return { key: sel, info: seen[sel] ?? null };
  const oldest = keys.filter(k => seen[k]).sort((a, b) => currentRound(seen[a]).date.localeCompare(currentRound(seen[b]).date))[0] ?? keys[0];
  return oldest ? { key: oldest, info: seen[oldest] ?? null } : null;
}
