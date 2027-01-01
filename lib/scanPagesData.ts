// ตัวโหลดของ /scanner และ /scan-desk (server เท่านั้น — อ่านด้วย fs ตอน build ของหน้า static ○)
// ไม่ import JSON ตรง: ไฟล์ไหนไม่มี / อ่านไม่ได้ → ถือว่าว่าง แล้ว build ยังผ่าน · อ่านทีละฟิลด์ ไม่ cast ทั้งไฟล์
// ทุกไฟล์อ่านด้วย path literal (lib/quantScannerFiles.ts อธิบายเหตุผล) · ห้ามอ่าน data/history/ (ใช้ data/generated/scan_hits.json)
import { shownBox } from './breakoutBox';
import path from 'path';
import { buildFirstDayMap } from '@/lib/firstDayMap';
import { buildSeen, newFromHits, type HitsToday } from '@/lib/firstSeen';
import { readScanHits } from '@/lib/historySummary/scanHits';
import { readOverview } from '@/lib/overviewData';
import { loadQsInputs, readJsonFile } from '@/lib/quantScannerFiles';
import { isObj, num, rcExtrasFromRaw, reportCardsFromRaw, rowsOf, str } from '@/lib/quantScannerInputs';
import { readByLight } from '@/lib/reportCardLight';
import type { FormulaData, TableId } from '@/lib/formulaTable';
import type { BoRow } from '@/lib/breakoutColumns';
import type { KellRow } from '@/lib/kellColumns';
import type { OneilRow } from '@/lib/oneilColumns';
import { sepaCompositeScore } from '@/lib/compositeScore';
import { badgeDays, badgeNote, badgeText, badgeTitle, readBearLeaders } from '@/lib/rs7BearLeaders';
import type { SepaRow } from '@/lib/sepaColumns';
import { avgAdtvMap, withAvgAdtv } from '@/lib/lekkungColumns';
import { pct } from '@/lib/strategyData/pct';
import type { DailyReport } from '@/lib/dailyReport';
import { dtPlanOf, type DtPlan, type DtRow, type LekkungDaytradeEntry } from '@/lib/lekkungDaytradeColumns';
import { getScanGeneratedAt } from '@/lib/scanGeneratedAt';
import { daysInScan } from '@/lib/scanDays';
import { tickerToSector } from '@/lib/sectorData';
import type { LekkungEntry } from '@/lib/strategyData/lekkung';
import { buildDesk } from '@/lib/scanDesk';
import { buildPages, type PageId, type ScanPageData } from '@/lib/scanPages';
import type { ScanHistoryData } from '@/lib/scanHistory';
import { scanDateOf } from '@/lib/staleScan';
import { isVcpRow, planMap } from '@/lib/strategyPage';

/** หุ้นใหม่จาก *_diff.json · ใช้เฉพาะไฟล์ที่เป็นวันเดียวกับสแกนและมีวันก่อนหน้าให้เทียบ */
function newFromDiff(d: unknown, scanDate: string | null): Set<string> | null {
  if (!scanDate || !isObj(d) || d.currentDate !== scanDate || !str(d.previousDate) || !Array.isArray(d.newTickers)) return null;
  return new Set(d.newTickers.filter((t): t is string => typeof t === 'string'));
}

/** ราคาปิดวันแรกของไม้ปัจจุบันต่อหุ้น จากไฟล์ประวัติของสแกน */
function firstPrices(file: unknown): Map<string, number> {
  if (!isObj(file) || !Array.isArray(file.tickers)) return new Map();
  return new Map([...buildFirstDayMap(file as unknown as ScanHistoryData)].flatMap(([t, f]) => (f ? [[t, f.price] as const] : [])));
}

const incompleteOf = (x: unknown) => rowsOf(x).flatMap(r => { const Ticker = str(r.Ticker); return Ticker ? [{ Ticker, Reason: str(r.Reason) ?? '' }] : []; });
const droppedOf = (diff: unknown) => (isObj(diff) && Array.isArray(diff.droppedTickers) ? diff.droppedTickers.length : 0);
const sectorName = (t: string) => tickerToSector[t]?.sector ?? null;

interface TableFiles { dtPlans: Map<string, DtPlan | null>; lekkung: unknown; lekkungHistory: unknown; incomplete: unknown; lekkungDiff: unknown; marketStage: unknown; daytrade: unknown; daytradeDiff: unknown; breakout: unknown; breakoutHistory: unknown; breakoutDiff: unknown; breakoutOthers: FormulaData['others'] }

/** แถวของตารางสูตรใน /scan-desk (Lekkung Growth · Lekkung Daytrade · Breakout) */
function formulaTables(f: TableFiles): Partial<Record<TableId, FormulaData>> {
  const first = isObj(f.lekkungHistory) && Array.isArray(f.lekkungHistory.tickers) ? buildFirstDayMap(f.lekkungHistory as unknown as ScanHistoryData) : new Map();
  const raw = (rowsOf(f.lekkung) as unknown as LekkungEntry[]).filter(r => str(r.Ticker));
  const growth = withAvgAdtv(raw, avgAdtvMap(f.marketStage, raw.map(r => r.Ticker)));
  const dtFile = isObj(f.daytrade) ? f.daytrade : {};
  const dt = (Array.isArray(dtFile.data) ? (dtFile.data as LekkungDaytradeEntry[]) : []).filter(r => str(r.Ticker));
  const boFirst = isObj(f.breakoutHistory) && Array.isArray(f.breakoutHistory.tickers) ? buildFirstDayMap(f.breakoutHistory as unknown as ScanHistoryData) : new Map();
  const bo = rowsOf(f.breakout).filter(r => str(r.Ticker)).map((r): [string, BoRow] => {
    const Ticker = str(r.Ticker)!;
    return [Ticker, { ...(r as unknown as BoRow), To_Break: pct(r.To_Break), Box_Width: pct(r.Box_Width), box: shownBox(r as Record<string, unknown>), days: daysInScan('breakout', Ticker), first: boFirst.get(Ticker) ?? null, sector: sectorName(Ticker) }];
  });
  return {
    breakout: {
      rows: Object.fromEntries(bo), generatedAt: getScanGeneratedAt('breakout'), incomplete: [], dropped: droppedOf(f.breakoutDiff), others: f.breakoutOthers,
    },
    lekkung: {
      rows: Object.fromEntries(growth.map(r => [r.Ticker, { ...r, days: daysInScan('lekkung', r.Ticker), first: first.get(r.Ticker) ?? null, sector: sectorName(r.Ticker) }])),
      generatedAt: getScanGeneratedAt('lekkung'), incomplete: incompleteOf(f.incomplete), dropped: droppedOf(f.lekkungDiff),
    },
    lekkung_daytrade: {
      rows: Object.fromEntries(dt.map((r): [string, DtRow] => [r.Ticker, { ...r, plan: f.dtPlans.get(r.Ticker) ?? null, days: daysInScan('lekkung_daytrade', r.Ticker), sector: sectorName(r.Ticker) }])),
      generatedAt: str(dtFile.generated_at), universe: num(dtFile.universe_count), incomplete: [], dropped: droppedOf(f.daytradeDiff),
    },
  };
}

/** แถวของไฟล์สแกน + จำนวนวัน / ราคาวันแรกของไม้ / กลุ่มธุรกิจ */
function scanRows<R>(file: unknown, history: unknown, scan: 'sepa' | 'kell' | 'oneil'): Record<string, R> {
  const first = isObj(history) && Array.isArray(history.tickers) ? buildFirstDayMap(history as unknown as ScanHistoryData) : new Map();
  return Object.fromEntries(rowsOf(file).flatMap(r => {
    const t = str(r.Ticker);
    return t ? [[t, { ...r, days: daysInScan(scan, t), first: first.get(t) ?? null, sector: sectorName(t) } as R]] : [];
  }));
}

/** แถวของตาราง SEPA: คอลัมน์ของไฟล์ + คะแนนรวม + ป้ายผู้นำตอนตลาดลง */
function sepaTable(f: ScannerFiles): FormulaData {
  const bear = readBearLeaders(f.bear);
  const rows = scanRows<SepaRow>(f.sepa, f.sepaHistory, 'sepa');
  for (const [t, r] of Object.entries(rows)) {
    const b = bear?.badges.get(t.toUpperCase());
    r['%_From_High'] = pct(r['%_From_High']);
    r.score = sepaCompositeScore({ RS_Rating: r.RS_Rating, Fundamental_Pass: r.Fundamental_Pass, '%_From_High': r['%_From_High'] as number });
    r.bear = bear && b ? { text: badgeText(b, bear), title: badgeTitle(b, bear), days: badgeDays(bear, t) } : null;
  }
  return {
    rows, generatedAt: getScanGeneratedAt('sepa'), incomplete: [], dropped: droppedOf(f.sepaDiff), others: f.others.sepa,
    note: bear && Object.values(rows).some(r => r.bear) ? badgeNote(bear) : null,
  };
}

interface ScannerFiles { sepa: unknown; sepaHistory: unknown; sepaDiff: unknown; bear: unknown; kell: unknown; kellHistory: unknown; kellDiff: unknown; oneil: unknown; oneilHistory: unknown; oneilDiff: unknown; others: { sepa: FormulaData['others']; kell: FormulaData['others']; oneil: FormulaData['others'] } }

/** แถวของตารางกลยุทธ์ใน /scanner (SEPA · Oliver Kell · CAN SLIM) */
function scannerTables(f: ScannerFiles): Partial<Record<TableId, FormulaData>> {
  return {
    sepa: sepaTable(f),
    kell: { rows: scanRows<KellRow>(f.kell, f.kellHistory, 'kell'), generatedAt: getScanGeneratedAt('oliver_kell'), incomplete: [], dropped: droppedOf(f.kellDiff), others: f.others.kell },
    oneil: { rows: scanRows<OneilRow>(f.oneil, f.oneilHistory, 'oneil'), generatedAt: getScanGeneratedAt('oneil'), incomplete: [], dropped: droppedOf(f.oneilDiff), others: f.others.oneil },
  };
}

export function loadScanPage(page: PageId): ScanPageData {
  const cwd = process.cwd();
  const inputs = loadQsInputs();
  const ov = readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json')));
  const combined = readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json'));
  const sepaFile = readJsonFile(path.join(cwd, 'data', 'scans', 'sepa.json'));
  const oneilFile = readJsonFile(path.join(cwd, 'data', 'scans', 'oneil.json'));
  const lekkung = readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung.json'));
  const breakout = readJsonFile(path.join(cwd, 'data', 'scans', 'breakout.json'));
  const ppbp = readJsonFile(path.join(cwd, 'data', 'scans', 'ppbp.json'));
  const daytrade = readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade.json'));
  const daytradeDiff = readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_diff.json'));
  const sparklines = readJsonFile(path.join(cwd, 'data', 'scans', 'sparklines.json'));
  const reportCard = readJsonFile(path.join(cwd, 'data', 'scans', 'report_card.json'));
  const history = readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans_history.json'));
  const tv = readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans.json'));
  const generatedAt = isObj(combined) ? str(combined.generated_at) : null;
  const scanDate = scanDateOf(generatedAt);

  const tvDesk = buildDesk({ tv, history, lekkung: daytrade, lekkungDiff: daytradeDiff });
  // ไม่มี tv_scans.json: Lekkung Daytrade ยังแสดงได้จากไฟล์ของตัวเอง ส่วน 5 สูตร TradingView = ดึงไม่สำเร็จ
  const desk = tvDesk ?? buildDesk({ tv: { trade_date: scanDate, scans: {}, stocks: {}, dates: [] }, history: null, lekkung: daytrade, lekkungDiff: daytradeDiff });
  const sepa = rowsOf(sepaFile), oneil = rowsOf(oneilFile);
  const plans = planMap({ sepa, oneil, kell: inputs.kell, rs7: inputs.rs7 }, ov.light?.nPass);

  const close = new Map(inputs.base.map(b => [b.ticker, b.price]));
  const todayOf = (list: unknown[]) => new Map(list.filter((t): t is string => typeof t === 'string').map(t => [t, close.get(t) ?? null]));
  const today: HitsToday = { vcp: todayOf(sepa.filter(isVcpRow).map(r => r.Ticker)), rs7: todayOf(inputs.rs7.map(r => r.ticker)), ppbp: todayOf(inputs.ppbp) };
  const hits = readScanHits();
  const deskNew = Object.fromEntries((desk?.scans ?? []).map(s => [s.id, new Set((desk?.stocks ?? []).filter(x => x.newIn.includes(s.id)).map(x => x.ticker))]));

  const rowsBy = (x: unknown) => new Map(rowsOf(x).flatMap(r => { const t = str(r.Ticker); return t ? [[t, r] as const] : []; }));
  const sameDay = isObj(tv) && tv.trade_date === scanDate;
  const sepaHist = readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_history.json'));
  const kellHist = readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell_history.json'));
  const breakoutHist = readJsonFile(path.join(cwd, 'data', 'scans', 'breakout_history.json'));
  const lekkungHist = readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_history.json'));
  const oneilHist = readJsonFile(path.join(cwd, 'data', 'scans', 'oneil_history.json'));
  const marketStage = readJsonFile(path.join(cwd, 'data', 'scans', 'market_stage.json'));
  const built = buildPages({
    first: { sepa: firstPrices(sepaHist), kell: firstPrices(kellHist), breakout: firstPrices(breakoutHist), lekkung: firstPrices(lekkungHist), oneil: firstPrices(oneilHist) },
    inputs, plans, desk, sepa, oneil, combined,
    // scan_values ใช้คู่กับไฟล์สแกนของวันเดียวกันเท่านั้น
    why: { tv: isObj(tv) && !sameDay ? { ...tv, scan_values: null } : tv, lekkung: rowsBy(lekkung), daytrade: rowsBy(daytrade), breakout: rowsBy(breakout), ppbp: rowsBy(ppbp) },
    missing: new Set(Object.entries({ lekkung, breakout, ppbp }).filter(([, x]) => x == null).map(([k]) => k)),
    marketStage,
    checklist: readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_checklist.json')),
    sparklines: isObj(sparklines) && isObj(sparklines.data) ? sparklines.data : {},
    fresh: {
      ...deskNew,
      sepa: newFromDiff(readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_diff.json')), scanDate),
      kell: newFromDiff(readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell_diff.json')), scanDate),
      oneil: newFromDiff(readJsonFile(path.join(cwd, 'data', 'scans', 'oneil_diff.json')), scanDate),
      breakout: newFromDiff(readJsonFile(path.join(cwd, 'data', 'scans', 'breakout_diff.json')), scanDate),
      lekkung: newFromDiff(readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_diff.json')), scanDate),
      ...Object.fromEntries(Object.entries(today).map(([k, t]) => [k, newFromHits(hits[k], t, scanDate)])),
    },
    seen: buildSeen({
      sepa: sepaHist,
      kell: kellHist,
      breakout: breakoutHist,
      lekkung: lekkungHist,
      oneil: oneilHist,
      daytrade: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_history.json')),
      formulas: history, reportCard,
    }, desk, scanDate, hits, today),
    reportCard: reportCardsFromRaw(reportCard, readJsonFile(path.join(cwd, 'data', 'scans', 'report_card_events.json'))),
    rcExtra: rcExtrasFromRaw(reportCard),
    byLight: readByLight(reportCard)?.scans,
  });
  const report = readJsonFile(path.join(cwd, 'data', 'scans', 'daily_report.json')) as DailyReport | null;
  const dtPlans = new Map((scanDate && report?.date === scanDate ? report.daytrade?.rows ?? [] : []).map(r => [r.ticker, dtPlanOf(r)] as const));
  const set = (tvDesk?.setClose ?? []).slice(-2).map(num);
  const own = built[page];
  return {
    page, ...own, labels: built.labels,
    light: ov.light, overviewAsOf: ov.asOf, generatedAt, scanDate,
    tradeDate: tvDesk?.tradeDate ?? null, dates: tvDesk?.dates ?? [],
    set: set[0] != null && set[1] != null ? [set[0], set[1]] : null,
    ...(page === 'desk' ? { tables: formulaTables({
      dtPlans, lekkung, lekkungHistory: lekkungHist, marketStage, daytrade, daytradeDiff, breakout, breakoutHistory: breakoutHist, breakoutOthers: built.others.breakout,
      breakoutDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'breakout_diff.json')),
      incomplete: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_incomplete.json')), lekkungDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_diff.json')),
    }) } : { tables: scannerTables({
      sepa: sepaFile, sepaHistory: sepaHist, sepaDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'sepa_diff.json')), bear: readJsonFile(path.join(cwd, 'data', 'scans', 'rs7_bear_leaders.json')),
      kell: readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell.json')), kellHistory: kellHist, kellDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell_diff.json')),
      oneil: oneilFile, oneilHistory: oneilHist, oneilDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'oneil_diff.json')),
      others: { sepa: built.others.sepa, kell: built.others.kell, oneil: built.others.oneil },
    }) }),
  };
}

