// "เจอครั้งแรก" ของหุ้นในหน้า /scanner: รอบที่ติดอยู่ตอนนี้เริ่มวันไหน ราคาเท่าไร ติดมากี่วัน — ฟังก์ชันล้วน
// กลยุทธ์ (sepa / kell / breakout / lekkung / oneil): วันเริ่มรอบมาจาก setupStarts ที่ Python ตัดสินแล้ว (lib/firstDay)
// Lekkung Daytrade: กฎเดิมของหน้านั้น (computeScanMarkers) · สูตร TradingView: splitSetups กฎเดียวกับ scripts/scan_setups.py
// ส่งลงหน้าเว็บเฉพาะผลต่อหุ้น ไม่ส่งไฟล์ history
import { firstDayOfCurrentSetup } from './firstDay';
import { STRATEGY_LABEL, STRATEGY_ORDER } from './quantScanner';
import { isObj, num, rowsOf, str } from './quantScannerInputs';
import { LEKKUNG_ID, type DeskData } from './scanDesk';
import { computeScanMarkers, markersFromSetupStarts } from './scanMarkers';
import { ANY, MULTI, type ScannerView } from './scannerView';

export const CANSLIM_ID = 'oneil';
/** หลุดครบเท่านี้วันสแกนติดกัน = จบรอบ (ค่าเดียวกับ SETUP_GAP_DAYS ใน scripts/scan_setups.py) */
export const SETUP_GAP_DAYS = 5;

export interface SeenInfo {
  /** วันเริ่มรอบปัจจุบัน */
  date: string;
  /** ราคาปิดวันนั้น · ไม่มี = null */
  price: number | null;
  /** จำนวนวันที่ติดในรอบนี้ */
  days: number;
  /** first = เจอครั้งแรก · again = เจอใหม่ (รอบเก่าจบแล้ว) · since = ติดตั้งแต่วันแรกที่เริ่มเก็บข้อมูล (ไม่รู้วันแรกจริง) */
  kind: 'first' | 'again' | 'since';
  /** รอบเริ่มก่อนช่วงที่ไฟล์เก็บวันที่ติดไว้ → days เป็นขั้นต่ำ */
  atLeast?: true;
}
export type SeenBySource = Record<string, Map<string, SeenInfo>>;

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

/** *_history.json ของหน้ากลยุทธ์ · firstDay = วันแรกที่มีข้อมูลสแกนนี้ · ใช้เฉพาะหุ้นที่ไฟล์บอกว่ายังติดในวันสแกน */
function fromHistory(raw: unknown, scanDate: string | null, firstDay: string | null, daytrade = false): Map<string, SeenInfo> {
  const out = new Map<string, SeenInfo>();
  const recs = isObj(raw) && Array.isArray(raw.tickers) ? rowsOf(raw.tickers) : [];
  const dataStart = daytrade ? recs.flatMap(r => strs(r.hitDates)).sort()[0] ?? null : firstDay;
  for (const r of recs) {
    const ticker = str(r.ticker), hitDates = strs(r.hitDates);
    if (!ticker || !scanDate || hitDates.at(-1) !== scanDate) continue;
    const closeByDate = Object.fromEntries(Object.entries(isObj(r.closeByDate) ? r.closeByDate : {}).flatMap(([d, v]) => { const n = num(v); return n == null ? [] : [[d, n]]; }));
    const setupStarts = strs(r.setupStarts);
    const m = daytrade ? computeScanMarkers(hitDates) : markersFromSetupStarts({ setupStarts, hitDates });
    const date = m.reentries.at(-1) ?? m.firstSeen;
    if (!date) continue;
    out.set(ticker, {
      date, price: firstDayOfCurrentSetup({ setupStarts: [date], closeByDate })?.price ?? null,
      days: hitDates.filter(d => d >= date).length,
      kind: date === dataStart ? 'since' : m.reentries.length ? 'again' : 'first',
      ...(date < hitDates[0] ? { atLeast: true as const } : {}),
    });
  }
  return out;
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
    out[s.id] = new Map(now.map(x => {
      const rounds = splitSetups(calendar.filter(d => byDay.get(d)!.has(x.ticker)), calendar), cur = rounds[rounds.length - 1];
      const i = at.get(cur.start);
      return [x.ticker, {
        date: cur.start, price: (i != null ? x.closes[i] : null) ?? null, days: cur.hits,
        kind: cur.start === calendar[0] ? 'since' : rounds.length > 1 ? 'again' : 'first',
      }];
    }));
  }
  return out;
}

export interface SeenRaw { sepa: unknown; kell: unknown; breakout: unknown; lekkung: unknown; oneil: unknown; daytrade: unknown; formulas: unknown; reportCard: unknown }

export function buildSeen(raw: SeenRaw, desk: DeskData | null, scanDate: string | null): SeenBySource {
  // วันแรกที่มีข้อมูลของแต่ละสแกน = scan_range.first_date ใน report_card.json
  const scans = isObj(raw.reportCard) && isObj(raw.reportCard.scans) ? raw.reportCard.scans : {};
  const start = (k: string) => { const s = scans[k]; return isObj(s) && isObj(s.scan_range) ? str(s.scan_range.first_date) : null; };
  return {
    sepa: fromHistory(raw.sepa, scanDate, start('sepa')),
    kell: fromHistory(raw.kell, scanDate, start('kell')),
    breakout: fromHistory(raw.breakout, scanDate, start('breakout')),
    lekkung: fromHistory(raw.lekkung, scanDate, start('lekkung_growth')),
    [CANSLIM_ID]: fromHistory(raw.oneil, scanDate, start('oneil')),
    [LEKKUNG_ID]: fromHistory(raw.daytrade, desk?.tradeDate ?? null, null, true),
    ...(desk ? fromFormulas(raw.formulas, desk) : {}),
  };
}

export interface SeenPick { label: string; info: SeenInfo | null }

/**
 * จุดเจอครั้งแรกที่จะแสดง: เลือกสูตร → สูตรนั้น · ไม่เลือกสูตรแต่เลือกกลยุทธ์ → กลยุทธ์นั้น
 * ไม่เลือก / "ทั้งหมด" / "ติด 2 สูตรขึ้นไป" → รายการที่ติดมานานสุดและยังติดอยู่ · RS-7 / PPBP ไม่มีประวัติวันเริ่ม = info null
 */
export function pickSeen(seen: Record<string, SeenInfo>, v: Pick<ScannerView, 'formula' | 'strategy'>, formulas: { id: string; label: string }[]): SeenPick | null {
  const label = new Map<string, string>([...STRATEGY_ORDER.map(k => [k, STRATEGY_LABEL[k]] as const), [CANSLIM_ID, 'CAN SLIM'], ...formulas.map(f => [f.id, f.label] as const)]);
  const one = v.formula && v.formula !== ANY && v.formula !== MULTI ? v.formula : !v.formula && v.strategy && v.strategy !== ANY ? v.strategy : null;
  if (one) return { label: label.get(one) ?? one, info: seen[one] ?? null };
  const oldest = [...label.keys()].filter(id => seen[id]).sort((a, b) => seen[a].date.localeCompare(seen[b].date))[0];
  return oldest ? { label: label.get(oldest)!, info: seen[oldest] } : null;
}
