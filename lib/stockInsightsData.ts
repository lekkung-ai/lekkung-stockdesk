// ตัวโหลดข้อมูลการ์ดใหม่ 3 ใบของหน้า /stock/[ticker] (server เท่านั้น)
// อ่านไฟล์ใน data/scans/ ตอน request ผ่าน fs แล้วส่งเฉพาะส่วนของหุ้นตัวนี้ไปที่ browser
// (report_card.json ~2.3 MB, market_stage_transitions.json ~0.9 MB ฯลฯ — ห้ามส่งทั้งไฟล์)
// ทุกไฟล์เขียน path แบบ literal ทีละไฟล์ (ห้ามส่งชื่อไฟล์เป็นตัวแปร — Turbopack จะลากทั้ง data/scans ~18 MB เข้า function)
// ทุกไฟล์อยู่ใน outputFileTracingIncludes ของ next.config.ts · cache ตาม mtime · อ่านไม่ได้ → ส่วนนั้นเป็น null
import fs from 'fs';
import path from 'path';
import {
  STRIP_SCANS,
  buildScanHistoryCard,
  groupRs,
  nvdrForTicker,
  type MoneyFlowCard,
  type RawReportCardScans,
  type RawSectorRsHistory,
  type StockInsights,
} from '@/lib/stockInsights';
import { overviewNPass, strategyPlanFor, vcpBaseFor } from '@/lib/stockStrategyPlanData';
import { buildLightStats, readLightTable, type LightTable } from '@/lib/reportCardLight';
import { shownRuns } from './stageConfirm';

/** history file ของแต่ละแถวในแถบ 30 วัน */
const HISTORY_FILE: Record<string, string> = {
  sepa: path.join(process.cwd(), 'data', 'scans', 'sepa_history.json'),
  kell: path.join(process.cwd(), 'data', 'scans', 'oliver_kell_history.json'),
  breakout: path.join(process.cwd(), 'data', 'scans', 'breakout_history.json'),
  lekkung: path.join(process.cwd(), 'data', 'scans', 'lekkung_history.json'),
  oneil: path.join(process.cwd(), 'data', 'scans', 'oneil_history.json'),
};

const cache = new Map<string, { mtimeMs: number; value: unknown }>();

/** อ่าน + แปลงไฟล์ครั้งเดียวต่อ mtime (index by ticker) */
function loadFile<T>(full: string, transform: (raw: unknown) => T): T | null {
  try {
    const { mtimeMs } = fs.statSync(full);
    const hit = cache.get(full);
    if (hit && hit.mtimeMs === mtimeMs) return hit.value as T;
    const value = transform(JSON.parse(fs.readFileSync(full, 'utf-8')) as unknown);
    cache.set(full, { mtimeMs, value });
    return value;
  } catch {
    return null;
  }
}

type ByTicker = Map<string, Record<string, unknown>>;
function indexList(list: unknown, key: string): ByTicker {
  const m: ByTicker = new Map();
  if (Array.isArray(list)) {
    for (const r of list as Record<string, unknown>[]) {
      const t = r?.[key];
      if (typeof t === 'string') m.set(t.toUpperCase(), r);
    }
  }
  return m;
}

const historyRows = (full: string) => loadFile(full, raw => indexList((raw as { tickers?: unknown })?.tickers, 'ticker'));
const stageTransitions = () => loadFile(path.join(process.cwd(), 'data', 'scans', 'market_stage_transitions.json'), raw => {
  const r = raw as { dates?: unknown; tickers?: unknown };
  return { dates: r?.dates, byTicker: indexList(r?.tickers, 'ticker') };
});
const scanDays = () => loadFile(path.join(process.cwd(), 'data', 'scans', 'scan_days.json'), raw => raw as Record<string, Record<string, unknown> | undefined>);
/** report_card: เก็บเฉพาะ setups แยกตามหุ้น + setup_summary (ไม่เก็บ scatter/hist ทั้งไฟล์ไว้ใน memory) */
const reportCard = () => loadFile(path.join(process.cwd(), 'data', 'scans', 'report_card.json'), raw => {
  const scans = (raw as { scans?: Record<string, { setups?: unknown; scan_range?: unknown; setup_summary?: Record<string, unknown>; by_light?: unknown }> })?.scans ?? {};
  const out: Record<string, { byTicker: Map<string, unknown[]>; summary: Record<string, unknown> | undefined; byLight: LightTable | null }> = {};
  for (const [k, v] of Object.entries(scans)) {
    const byTicker = new Map<string, unknown[]>();
    if (Array.isArray(v?.setups)) {
      for (const s of v.setups as Record<string, unknown>[]) {
        const t = s?.ticker;
        if (typeof t !== 'string') continue;
        const arr = byTicker.get(t) ?? [];
        arr.push(s);
        byTicker.set(t, arr);
      }
    }
    const sum = v?.setup_summary;
    out[k] = {
      byLight: readLightTable(v?.by_light),
      byTicker,
      summary: sum ? { n_closed: sum.n_closed, win_rate_pct: sum.win_rate_pct, avg_return_pct: sum.avg_return_pct, avg_mfe_pct: sum.avg_mfe_pct, by_stage: sum.by_stage_confirmed ?? sum.by_stage, scan_range: v?.scan_range } : undefined,
    };
  }
  return out;
});
const nvdr = () => loadFile(path.join(process.cwd(), 'data', 'scans', 'nvdr.json'), raw => raw as { latest_date?: unknown; today?: unknown; '5d'?: unknown });
const sectorRs = () => loadFile(path.join(process.cwd(), 'data', 'scans', 'sector_rs_history.json'), raw => raw as RawSectorRsHistory);

export interface InsightsGroup { market: string | null; sector: string | null; subsector: string | null }

export function stockInsightsFor(ticker: string, group: InsightsGroup, opts: { isFund: boolean }): StockInsights {
  const t = ticker.toUpperCase();
  // ไฟวันนี้ อ่านครั้งเดียวต่อ request แล้วส่งต่อให้ทั้งการ์ดแผนกลยุทธ์ (ไม้ทดลอง) และตารางผลตามไฟ
  const nPass = overviewNPass();

  // ① แผนตามกลยุทธ์ — กองทุน/REIT ไม่มีการ์ดนี้ · กฎชุดเดียวกับ /scanner
  const strategyPlan = opts.isFund ? null : strategyPlanFor(t, nPass);
  const vcpBase = opts.isFund ? null : vcpBaseFor(t);

  // ② ประวัติในสแกน
  const st = stageTransitions();
  const rc = reportCard();
  const rcForTicker: RawReportCardScans = {};
  if (rc) {
    for (const [k, v] of Object.entries(rc)) rcForTicker[k] = { setups: v.byTicker.get(t) ?? [], setup_summary: v.summary };
  }
  const hitDates: Record<string, unknown> = {};
  for (const s of STRIP_SCANS) hitDates[s.key] = historyRows(HISTORY_FILE[s.key])?.get(t)?.hitDates;
  const history = buildScanHistoryCard({
    ticker: t,
    dates: st?.dates,
    // Stage ยืนยัน (confirmedRuns · แบบ D) ถ้ามี · ไฟล์เก่า = runs ดิบ
    stageRuns: (() => { const r = st?.byTicker.get(t) as { runs?: unknown; confirmedRuns?: unknown } | undefined; return r ? shownRuns(r) : undefined; })(),
    hitDates,
    scanDays: scanDays(),
    reportCard: rc ? rcForTicker : null,
  });
  // ผลถือ 10 วันตามไฟวันนี้ (by_light) — ไม่มี by_light / ไม่มีไฟวันนี้ → null แล้วหน้าใช้ตารางเดิม
  if (history && rc) {
    const tables: Record<string, LightTable | null> = {};
    for (const [k, v] of Object.entries(rc)) tables[k] = v.byLight;
    history.lightStats = buildLightStats(nPass, tables, history.stats.map(s => ({ scan: s.scan, label: s.label })));
  }

  // ③ แรงเงิน & กลุ่ม — กองทุนไม่อยู่ในตัวเลขกลุ่ม → ไม่ใช้ RS กลุ่ม
  const flow = nvdrForTicker(nvdr(), t);
  const rs = opts.isFund ? null : groupRs(sectorRs(), group.market, group.sector, group.subsector);
  const moneyFlow: MoneyFlowCard | null = flow.today || flow.d5 || rs ? { ...flow, rs } : null;

  return { strategyPlan, vcpBase, history, moneyFlow };
}
