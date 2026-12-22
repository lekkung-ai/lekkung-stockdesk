// /scanner: รวมหุ้นจากกลยุทธ์ (lib/quantScanner) กับหุ้นที่ติดสูตรคัดหุ้น (lib/scanDesk) เป็นหุ้นละ 1 แถว — ฟังก์ชันล้วน
// หุ้นที่ติดเฉพาะสูตรคัดหุ้น: tab = null = "ไม่มีจุดเข้า" (ห้ามคิดจุดเข้าให้) อยู่เฉพาะแท็บ "ทั้งหมด" ต่อท้ายรายชื่อ
// Stage / ADTV / P/E จาก market_stage.json · RS / ราคา จาก combined.json
import { CANSLIM_ID, type SeenBySource, type SeenInfo } from './firstSeen';
import type { DeskData } from './scanDesk';
import { chipMap, type QsInputs, type QsRow, type QsTab, type StrategyKey } from './quantScanner';
import { num, rowsOf, str } from './quantScannerInputs';
import type { NewByStrategy } from './strategyCards';
import { pendingOf, shownDays, shownStage, type StagePending } from './stageConfirm';

/** full = ราคา 6 เดือน + EMA50 จาก tv_scans.json (ตรงกับ dates) · short = กราฟย่อจาก sparklines.json · none = ไม่มีราคา */
export type ChartKind = 'full' | 'short' | 'none';

export interface ScannerStock extends Omit<QsRow, 'tab'> {
  tab: QsTab | null;
  /** ผ่านกลยุทธ์หลักด้วย แต่ไม่เข้าเกณฑ์ขึ้นลิสต์ (ราคา < 2 บาท / กองทุน) */
  excluded: StrategyKey[];
  name: string;
  stageDays: number | null;
  pending: StagePending | null;
  pe: number | null;
  canslim: boolean;
  scans: string[];
  newIn: string[];
  /** กลยุทธ์ที่เพิ่งติดวันนี้ (จาก *_diff.json ของกลยุทธ์นั้น) */
  newStrategies: StrategyKey[];
  chg: number | null;
  valueMb: number | null;
  high52: number | null;
  /** จำนวนวันที่ติดสูตร eFin ในช่วง dates (6 เดือน) */
  efinDays: number;
  /** วันเริ่มรอบปัจจุบันของทุกกลยุทธ์ / สูตรที่ติดอยู่ (lib/firstSeen) */
  seen: Record<string, SeenInfo>;
  chart: ChartKind;
  closes: (number | null)[];
  ema50: (number | null)[];
}

export interface ScannerRaw { combined: unknown; marketStage: unknown; sparklines: Record<string, unknown>; newBy?: NewByStrategy; seen?: SeenBySource }

const known = (a: (number | null)[]) => a.filter(v => v != null).length;

export function mergeStocks(rows: QsRow[], inputs: QsInputs, desk: DeskData | null, raw: ScannerRaw): ScannerStock[] {
  const byTicker = (x: unknown, key: string) => new Map(rowsOf(x).map(r => [str(r[key]), r] as const));
  const combined = byTicker(raw.combined, 'ticker'), stages = byTicker(raw.marketStage, 'Ticker');
  const deskBy = new Map((desk?.stocks ?? []).map(s => [s.ticker, s]));
  const chips = chipMap(inputs);
  const listed = new Set(rows.map(r => r.ticker));

  const extend = (r: Omit<QsRow, 'tab'> & { tab: QsTab | null }): ScannerStock => {
    const d = deskBy.get(r.ticker), m = stages.get(r.ticker);
    const canslim = combined.get(r.ticker)?.oneil === true;
    const sp = raw.sparklines[r.ticker];
    const short = Array.isArray(sp) ? sp.map(num).filter((v): v is number => v != null) : [];
    // กราฟเต็มเมื่อ tv_scans.json มีราคามากกว่ากราฟย่อ (หุ้นเข้าใหม่มีไม่ครบ 6 เดือนก็ได้)
    const chart: ChartKind = d && known(d.closes) > Math.max(1, short.length) ? 'full' : short.length > 1 ? 'short' : 'none';
    return {
      ...r,
      excluded: r.tab == null ? (chips.get(r.ticker) ?? []).map(c => c.key) : [],
      name: d?.name ?? '', stageDays: shownDays(m), pending: pendingOf(m), pe: num(m?.PE_Ratio),
      canslim,
      scans: d?.scans ?? [], newIn: d?.newIn ?? [],
      newStrategies: r.chips.map(c => c.key).filter(k => raw.newBy?.[k]?.has(r.ticker)), chg: d?.chg ?? null, valueMb: d?.valueMb ?? null, high52: d?.high52 ?? null,
      efinDays: d?.efinDays.length ?? 0, chart,
      seen: Object.fromEntries([...r.chips.map(c => c.key), ...(canslim ? [CANSLIM_ID] : []), ...(d?.scans ?? [])].flatMap(id => { const x = raw.seen?.[id]?.get(r.ticker); return x ? [[id, x]] : []; })),
      closes: chart === 'full' ? d!.closes : chart === 'short' ? short : [],
      ema50: chart === 'full' ? d!.ema50 : [],
    };
  };

  const formulaOnly = (desk?.stocks ?? []).filter(s => s.scans.length > 0 && !listed.has(s.ticker)).map(s => {
    const c = combined.get(s.ticker), m = stages.get(s.ticker);
    return extend({
      ticker: s.ticker, price: num(c?.price) ?? s.close, stage: shownStage(m) ?? shownStage(c), rs: num(c?.rs_score),
      adtv: num(m?.['ADTV(MB)']), subsector: inputs.subsector[s.ticker] ?? null, chips: [], tab: null, nearestPct: null,
    });
  });
  return [...rows.map(extend), ...formulaOnly];
}
