// หน้า "แผนพรุ่งนี้" (/daily-report) + หัวข้อ "วันนี้สแกนเปลี่ยนอะไร" บนหน้าแรก — ฟังก์ชันล้วน ไม่มี I/O
// เกณฑ์ SEPA / Growth / Stage ใช้ฟังก์ชันเดิมใน lib/dailyReportTabs · ไฟล์ไหนหรือส่วนไหนหาย = ส่วนนั้นว่าง ไม่พัง
import { RV_LABEL, TRIGGER_LABEL, type DailyReport, type DtRow, type NewsFlag } from './dailyReport';
import { rankSepa, sepaReadyList, stageWatchLists, WATCH_NEAR_HIGH_PCT, type GrowthRow, type SepaRow } from './dailyReportTabs';
import { currentHref } from './formulaTable';
import { fyShort, quarterShort } from './growthPeriod';
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import { stageWarning } from './scanNotes';
import { pendingLabel, pendingOf, shownStage, type StageConfirmFields } from './stageConfirm';
import { signedPct, thaiShortDate } from './overviewData';
import { toNum, vcpFootprint, vcpTooltip } from './sepaTier';
import { isSetTradingDay } from './setHolidays';

export type PlanSource = 'sepa' | 'daytrade' | 'growth';
/** ลำดับสูตรที่ให้ราคา: หุ้นเข้าหลายสูตรใช้ราคาของตัวแรกที่มีจุดเข้าใช้ได้ */
export const PLAN_SOURCES: PlanSource[] = ['sepa', 'daytrade', 'growth'];
export const PLAN_LABEL: Record<PlanSource, string> = { sepa: 'SEPA', daytrade: 'Daytrade', growth: 'Growth' };
/** 2 ส่วนของหน้า ตามสูตรที่ให้ราคา */
export type PlanStyle = 'short' | 'hold';
export const styleOf = (r: PlanRow): PlanStyle => (r.from[0].key === 'daytrade' ? 'short' : 'hold');
export const PLAN_VISIBLE_ROWS = 15;
export const NAMES_VISIBLE = 8;

export interface PlanTag { key: PlanSource; isNew: boolean }
export interface PlanRow {
  ticker: string;
  close: number;
  /** ต้องผ่าน */
  entry: number;
  /** อีก % ถึงจุดที่ต้องผ่าน */
  away: number;
  /** ออกเมื่อหลุด — ของสูตรเดียวกับ entry เท่านั้น · สูตรไม่มีจุดออก = null */
  stop: number | null;
  /** ราคาทั้งสองคืออะไร เช่น "High วัน" / "pivot" / "High รอบปี" · "Low วัน" / "จุดคัท VCP" · ไม่มีราคา = null */
  entryKind: string | null;
  stopKind: string | null;
  /** สูตรที่ให้ราคาอยู่หน้าสุด แล้วตามด้วยสูตรอื่นที่หุ้นติดวันนี้ */
  from: PlanTag[];
  /** ติดทั้ง SEPA และ Growth */
  both: boolean;
  /** Stage ที่ยืนยันยังไม่ใช่ขาขึ้น: "รอยืนยัน Bull 1/3" / "Stage Warning" · ขาขึ้นแล้ว หรือไม่มีข้อมูล = null */
  wait: string | null;
  /** วอลุ่มเทียบเฉลี่ย (เท่า) เฉพาะแถวที่ราคามาจาก Daytrade */
  relVol: number | null;
  why: string[];
  vcp: { text: string; note: string | null } | null;
  /** หุ้นที่ควรได้ภายใน 10:30 (ล้านหุ้น) */
  vol1030: number | null;
  events: { text: string; title: string | null }[];
}

export interface ChangeNames { added: string[]; dropped: string[] }
export interface ScanChanges {
  sepa: (ChangeNames & { href: string }) | null;
  growth: (ChangeNames & { href: string }) | null;
  daytrade: (ChangeNames & { href: string }) | null;
  stage: { entered: string[]; fell: string[]; href: string } | null;
}

export interface TomorrowPlan {
  date: string | null;
  nextDay: string | null;
  /** Stage ยืนยันเป็นขาขึ้นแล้ว (หรือไม่มีข้อมูล Stage) */
  rows: PlanRow[];
  /** ใกล้จุดเข้าแต่ Stage ยังไม่ยืนยัน */
  waiting: PlanRow[];
  changes: ScanChanges;
  warnings: string[];
}

/** ระยะจากราคาปิดถึงจุดที่ต้องผ่าน (%) เทียบกับจุดที่ต้องผ่าน — ความหมายเดียวกับ VCP_ToPivot ("อีก x% ถึงจุดเข้า" ใน /scanner) */
export function toEntryPct(close: number, entry: number): number {
  return ((entry - close) / entry) * 100;
}

export interface PlanInputs {
  report: DailyReport | null;
  /** แถวของ sepa.json (จุดคัทอยู่ที่นี่ ไม่ได้อยู่ใน daily_report) */
  sepaScan: { Ticker?: unknown; VCP_Pivot?: unknown; VCP_Stop?: unknown }[];
  /** ADTV(MB) จาก market_stage.json */
  adtv: Record<string, number | null | undefined>;
  /** แถวของ market_stage.json ต่อหุ้น (ไม่ส่ง = ไม่แยกกลุ่มรอยืนยัน) */
  stage?: Record<string, StageConfirmFields | undefined>;
  /** อยู่ใน sector_map และไม่ใช่กองทุน/REIT */
  isStock: (ticker: string) => boolean;
}

type Price = { close: number; entry: number; stop: number | null };
/** ราคา > 0 · ตัดเศษทศนิยมลอยของไฟล์ (24.7000007629 → 24.7) ก่อนเทียบกับจุดเข้า */
const pos = (v: unknown): number | null => { const n = toNum(v); return n != null && n > 0 ? Math.round(n * 1e4) / 1e4 : null; };
const price = (close: unknown, entry: unknown, stop: unknown): Price | null => {
  const c = pos(close), e = pos(entry);
  return c == null || e == null || e < c ? null : { close: c, entry: e, stop: pos(stop) };
};

function eventText(e: NewsFlag): string {
  // "XD ใน 6 วัน" นับจากวันที่สร้างไฟล์ → เขียนวันจริงแทน
  return e.type === 'xd_soon' ? e.label.replace(/\s*(ใน \d+ วัน|วันนี้)$/, '') : e.label;
}

/** เกณฑ์เดียวกับคำเตือน Stage ของหน้า Quant Scanner */
function waitOf(r: StageConfirmFields | undefined): string | null {
  const stage = shownStage(r), pending = pendingOf(r);
  return stageWarning('near', stage, pending) == null ? null : pending ? pendingLabel(pending) : `Stage ${stage}`;
}

export function buildPlanRows({ report, sepaScan, adtv, stage, isStock }: PlanInputs): PlanRow[] {
  const sepaRows: SepaRow[] = report?.sepa?.rows ?? [];
  const dtRows: DtRow[] = report?.daytrade?.rows ?? [];
  const growthRows: GrowthRow[] = report?.growth?.rows ?? [];
  const bySepa = new Map(sepaRows.map(r => [r.Ticker, r]));
  const byDt = new Map(dtRows.map(r => [r.ticker, r]));
  const byGrowth = new Map(growthRows.map(r => [r.ticker, r]));
  const scan = new Map(sepaScan.map(r => [r.Ticker, r]));

  const prices: Record<PlanSource, Map<string, Price>> = { sepa: new Map(), daytrade: new Map(), growth: new Map() };
  const put = (k: PlanSource, t: string, stale: boolean, p: Price | null) => { if (!stale && p) prices[k].set(t, p); };
  for (const { row: r } of sepaReadyList(rankSepa(sepaRows, DEFAULT_MIN_ADTV_MB))) {
    // sepa.json คนละรอบกับสรุป (pivot ไม่ตรง) → จุดคัทนั้นไม่ใช่ของ pivot นี้
    const s = scan.get(r.Ticker);
    const stop = s && toNum(s.VCP_Pivot) === toNum(r.VCP_Pivot) ? s.VCP_Stop : null;
    put('sepa', r.Ticker, r.price_stale, price(r.Price, r.VCP_Pivot, stop));
  }
  for (const r of dtRows) if (r.rv_tier === 'hi') put('daytrade', r.ticker, r.price_stale, price(r.close, r.trigger, r.stop));
  for (const r of growthRows) {
    if (r.pct_from_52w_high != null && r.pct_from_52w_high >= -WATCH_NEAR_HIGH_PCT) put('growth', r.ticker, r.price_stale, price(r.close, r.high_52w, null));
  }

  const out: PlanRow[] = [];
  for (const ticker of new Set(PLAN_SOURCES.flatMap(k => [...prices[k].keys()]))) {
    if (!isStock(ticker) || !inMinAdtv(adtv[ticker], DEFAULT_MIN_ADTV_MB)) continue;
    const main = PLAN_SOURCES.find(k => prices[k].has(ticker))!;
    const p = prices[main].get(ticker)!;
    const se = bySepa.get(ticker), dt = byDt.get(ticker), gr = byGrowth.get(ticker);
    const inScan: Record<PlanSource, boolean> = { sepa: !!se, daytrade: !!dt, growth: !!gr };
    // Daytrade เปลี่ยนเกือบทั้งชุดทุกวัน → ไม่ติดป้าย "ใหม่"
    const isNew: Record<PlanSource, boolean> = { sepa: se?.status === 'new', daytrade: false, growth: gr?.status === 'new' };
    const why: string[] = [];
    if (se) why.push(`SEPA: ผ่าน Trend Template ครบ 8 ข้อ${main === 'sepa' ? ' และฐาน VCP แกว่งแคบลง · จุดที่ต้องผ่าน = pivot' : ''}`);
    if (dt) {
      why.push(`Daytrade: ${dt.rv_tier ? `วอลุ่ม${RV_LABEL[dt.rv_tier]}` : 'ผ่านสแกนวันนี้'}`
        + (main === 'daytrade' ? `${dt.trigger_kind ? ` · จุดที่ต้องผ่าน = ${TRIGGER_LABEL[dt.trigger_kind]}` : ''}${dt.stop_kind ? ` · จุดออก = ${dt.stop_kind === 'low' ? 'Low วัน' : 'ราคาปิดวันก่อน'}` : ''}` : ''));
    }
    if (gr) {
      const fy = fyShort(gr.rev_gr_period), q = quarterShort(gr.growth_quarter_end);
      why.push(['Growth: ' + (gr.rev_gr_fy != null ? `รายได้ ${signedPct(gr.rev_gr_fy, 1)}${fy ? ` (${fy})` : ''}` : 'ผ่านสแกนวันนี้'),
        ...(gr.profit_gr_q_yoy != null ? [`กำไรไตรมาส ${signedPct(gr.profit_gr_q_yoy, 1)}${q ? ` (${q})` : ''}`] : []),
        ...(main === 'growth' ? ['จุดที่ต้องผ่าน = High รอบปี'] : [])].join(' · '));
    }
    const foot = se ? vcpFootprint(se) : null;
    const events = [...(se?.events ?? dt?.events ?? gr?.events ?? [])]
      .filter(e => e.type !== 'xd_soon' || !e.date || !report?.date || e.date > report.date);
    out.push({
      ticker, ...p, away: toEntryPct(p.close, p.entry),
      from: [main, ...PLAN_SOURCES.filter(k => k !== main && inScan[k])].map(key => ({ key, isNew: isNew[key] })),
      entryKind: main === 'sepa' ? 'pivot' : main === 'growth' ? 'High รอบปี' : dt?.trigger_kind ? TRIGGER_LABEL[dt.trigger_kind] : null,
      stopKind: p.stop == null ? null : main === 'sepa' ? 'จุดคัท VCP' : dt?.stop_kind ? (dt.stop_kind === 'low' ? 'Low วัน' : 'ปิดวันก่อน') : null,
      both: inScan.sepa && inScan.growth,
      wait: waitOf(stage?.[ticker]),
      relVol: main === 'daytrade' ? toNum(dt?.rel_vol) : null,
      why,
      vcp: foot && se ? { text: foot, note: vcpTooltip(se) } : null,
      vol1030: dt?.min_vol_1030 != null ? dt.min_vol_1030 / 1e6 : null,
      events: events.map(e => ({ text: `${eventText(e)}${e.date ? ` ${thaiShortDate(e.date)}` : ''}`, title: e.title ?? null })),
    });
  }
  return out.sort((a, b) => a.away - b.away || a.ticker.localeCompare(b.ticker));
}

export function buildScanChanges(report: DailyReport | null): ScanChanges {
  const { sepa: sp, growth: g, daytrade: dt, market_stage: ms } = report ?? {};
  const news = (rows: { ticker: string; status: string }[]) => rows.filter(r => r.status === 'new').map(r => r.ticker);
  let sepa: ScanChanges['sepa'] = null;
  if (sp) {
    const before = new Set(rankSepa(sp.prev_rows ?? [], DEFAULT_MIN_ADTV_MB).map(x => x.row.Ticker));
    sepa = {
      added: rankSepa(sp.rows ?? [], DEFAULT_MIN_ADTV_MB).filter(x => x.row.status === 'new').map(x => x.row.Ticker),
      dropped: (sp.dropped ?? []).filter(d => before.has(d.ticker)).map(d => d.ticker),
      href: currentHref(sp.page),
    };
  }
  const stage = ms ? stageWatchLists(ms) : null;
  return {
    sepa,
    growth: g ? { added: news(g.rows ?? []), dropped: (g.dropped ?? []).map(d => d.ticker), href: currentHref(g.page) } : null,
    daytrade: dt ? { added: news(dt.rows ?? []), dropped: (dt.dropped ?? []).map(d => d.ticker), href: currentHref(dt.page) } : null,
    stage: ms && stage ? { entered: stage.entered.map(m => m.ticker), fell: stage.fellToBear.map(m => m.ticker), href: ms.page } : null,
  };
}

/** วันทำการ SET ถัดจาก iso (ใช้เมื่อไฟล์สรุปไม่มีปฏิทิน) */
export function nextTradingDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  for (let i = 0; i < 30; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isSetTradingDay(d.toISOString().slice(0, 10))) break;
  }
  return d.toISOString().slice(0, 10);
}

export function buildPlan(inputs: PlanInputs): TomorrowPlan {
  const { report } = inputs;
  const date = report?.date ?? null, all = buildPlanRows(inputs);
  return {
    date,
    nextDay: report?.calendar?.next_trading_day ?? (date ? nextTradingDay(date) : null),
    rows: all.filter(r => r.wait == null),
    waiting: all.filter(r => r.wait != null),
    changes: buildScanChanges(report),
    warnings: report?.warnings ?? [],
  };
}

/** เกิน max ชื่อ → ส่วนที่เหลือย่อเป็น "+N" */
export function splitNames(names: string[], max = NAMES_VISIBLE): { shown: string[]; more: string[] } {
  return { shown: names.slice(0, max), more: names.slice(max) };
}
