// การ์ดของแถว "กลยุทธ์" ในหน้า /scanner: จำนวนในไฟล์สแกน → เหลือในรายชื่อเท่าไร หายเพราะอะไร — ฟังก์ชันล้วน
// ใช้กติกาของ lib/quantScanner / lib/breakoutRules ที่มีอยู่ ไม่มีเกณฑ์ใหม่ที่นี่
import { BREAKOUT_BOX_WIDTH_MAX_DEFAULT } from './breakoutRules';
import { chipMap, STRATEGY_ORDER, type QsInputs, type QsRow, type StrategyKey } from './quantScanner';
import { isObj, str } from './quantScannerInputs';
import type { ScannerStock } from './scannerStocks';
import { strategyStocks, type ScannerView } from './scannerView';

/** เหตุที่หุ้นในไฟล์สแกนไม่ขึ้นรายชื่อ (คิดครั้งเดียวตอน build · 1 หุ้นนับเหตุเดียว) */
export type LostKey = 'price' | 'box' | 'toBreak' | 'alone' | 'other';
export interface StrategyFile { total: number; lost: Partial<Record<LostKey, number>> }
export type StrategyFiles = Record<StrategyKey, StrategyFile>;
export type NewByStrategy = Partial<Record<StrategyKey, ReadonlySet<string>>>;

export const LOST_LABEL: Record<LostKey, string> = {
  price: 'ราคาต่ำกว่า 2 บาท หรือกองทุน', box: `กรอบกว้างเกิน ${BREAKOUT_BOX_WIDTH_MAX_DEFAULT}%`,
  toBreak: 'ยังห่างจุดเบรกมาก', alone: 'ไม่ผ่านกลยุทธ์อื่น', other: 'ข้อมูลในไฟล์ไม่ครบ',
};

/** กลยุทธ์ที่ไม่มีจุดเข้าให้ใช้ (Kell ยังไม่มีจุดเข้าที่ทดสอบแล้ว · Lekkung Growth = คุณภาพ) → การ์ดเขียน "ไม่มีจุดเข้า" ไม่ขึ้น 0 */
export const NO_ENTRY_STRATEGIES: ReadonlySet<StrategyKey> = new Set(['kell', 'lekkung']);

export function strategyFiles(inputs: QsInputs, rows: QsRow[]): StrategyFiles {
  const chips = chipMap(inputs), listed = new Set(rows.map(r => r.ticker));
  const box = new Map(inputs.breakout.map(b => [b.Ticker, b.boxWidth]));
  const tickers: Record<StrategyKey, string[]> = {
    sepa: inputs.sepa.map(r => r.Ticker), kell: inputs.kell.map(r => r.Ticker), rs7: inputs.rs7.map(r => r.ticker),
    breakout: inputs.breakout.map(r => r.Ticker), lekkung: inputs.lekkung, ppbp: inputs.ppbp,
  };
  const why = (k: StrategyKey, t: string): LostKey | null => {
    if (chips.get(t)?.some(c => c.key === k)) return listed.has(t) ? null : 'price';
    if (k === 'ppbp') return 'alone';
    if (k !== 'breakout') return 'other';
    const w = box.get(t);
    return w == null ? 'other' : w > BREAKOUT_BOX_WIDTH_MAX_DEFAULT ? 'box' : 'toBreak';
  };
  return Object.fromEntries(STRATEGY_ORDER.map(k => {
    const list = [...new Set(tickers[k])], lost: StrategyFile['lost'] = {};
    for (const t of list) { const w = why(k, t); if (w) lost[w] = (lost[w] ?? 0) + 1; }
    return [k, { total: list.length, lost }];
  })) as StrategyFiles;
}

/** หุ้นใหม่ของกลยุทธ์จาก *_diff.json · ใช้เฉพาะไฟล์ที่เป็นวันเดียวกับสแกน และมีวันก่อนหน้าให้เทียบ */
export function newFromDiffs(diffs: Partial<Record<StrategyKey, unknown>>, scanDate: string | null): NewByStrategy {
  const out: NewByStrategy = {};
  for (const k of STRATEGY_ORDER) {
    const d = diffs[k];
    if (scanDate && isObj(d) && d.currentDate === scanDate && str(d.previousDate) && Array.isArray(d.newTickers)) {
      out[k] = new Set(d.newTickers.filter((t): t is string => typeof t === 'string'));
    }
  }
  return out;
}

export interface CardNumbers {
  shown: number;
  /** จากสีชิปของกลยุทธ์นั้นเอง · null = กลยุทธ์ไม่มีจุดเข้า */
  today: number | null;
  near: number | null;
  /** null = ไม่มีไฟล์เทียบวันก่อน */
  fresh: number | null;
  /** เหตุที่หาย รวมกับ shown = total ของไฟล์เสมอ */
  lost: { label: string; n: number }[];
}

export function cardNumbers(rows: ScannerStock[], v: ScannerView, k: StrategyKey, saved: ReadonlySet<string>, file: StrategyFile, hasDiff: boolean): CardNumbers {
  const shown = strategyStocks(rows, v, k, saved);
  const color = (c: string) => shown.filter(r => r.chips.some(x => x.key === k && x.color === c)).length;
  const all = rows.filter(r => r.chips.some(c => c.key === k));
  const illiquid = all.filter(r => (r.adtv ?? 0) < v.minAdtv).length;
  const noEntry = NO_ENTRY_STRATEGIES.has(k);
  const lost = [
    { label: `ซื้อขายเฉลี่ยไม่ถึง ${v.minAdtv} ลบ.`, n: illiquid },
    ...(Object.entries(file.lost) as [LostKey, number][]).map(([key, n]) => ({ label: LOST_LABEL[key], n })),
    { label: 'ไม่ผ่านปุ่มหรือตัวกรองอื่นที่เลือกอยู่', n: all.length - illiquid - shown.length },
  ].filter(x => x.n > 0);
  return {
    shown: shown.length, today: noEntry ? null : color('green'), near: noEntry ? null : color('yellow'),
    fresh: hasDiff ? shown.filter(r => r.newStrategies.includes(k)).length : null, lost,
  };
}
