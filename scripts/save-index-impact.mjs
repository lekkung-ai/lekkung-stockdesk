// index_impact.json snapshot (schema format 1 · สัญญากับ group-rotation: claude/index_impact_schema.md)
// ดึง + สูตรจาก lib/indexImpact.ts และ lib/investorType.ts ตัวเดียวกับ /api/index-impact · /api/investor-type
// (Node ≥ 22.6: node --experimental-strip-types scripts/save-index-impact.mjs ...) · ไม่มีสูตรซ้ำที่นี่
//
// ใช้: node --experimental-strip-types scripts/save-index-impact.mjs --out <path> [--set-index-csv <SET_INDEX.csv>]
//        [--non-trading] [--now <ISO>]
//   --non-trading  pipeline บอกว่าวันนี้ตลาดไม่เปิด (เหมือน lib/setHolidays) → ธง not_trading_day → ไม่เขียนไฟล์
// วันหยุด / ตลาดไม่เปิด = ไม่เขียนทับไฟล์เดิม (และ daily-scan ไม่เก็บ history) · ทุกกรณี exit 0 (step ไม่ทำให้ job แดง)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const lib = (name) => import(pathToFileURL(path.join(HERE, '..', 'lib', name)).href);

export const FORMAT = 1;
const BKK_OFFSET_MS = 7 * 3600 * 1000;
const r = (x, d) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);

/** ISO เวลาไทย (+07:00) ของ Date */
export function bkkIso(d) {
  return new Date(d.getTime() + BKK_OFFSET_MS).toISOString().replace(/\.\d{3}Z$/, '+07:00');
}
/** YYYY-MM-DD ตามเวลาไทย */
export const bkkDate = (d) => bkkIso(d).slice(0, 10);

/** วันซื้อขายล่าสุด ณ วันนี้ (วันนี้ถ้าตลาดเปิด ไม่งั้นย้อนจนเจอวันทำการ) */
export function latestTradingDay(today, isSetTradingDay) {
  const d = new Date(`${today}T00:00:00Z`);
  for (let i = 0; i < 15; i++) {
    const iso = d.toISOString().slice(0, 10);
    if (isSetTradingDay(iso)) return iso;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return today;
}

/** ราคาปิดของวันนั้นใน SET_INDEX.csv (คอลัมน์แรก = วันที่ · Close) · ไม่มีไฟล์ / ไม่มีวัน = null */
export function csvCloseOn(csvPath, date) {
  if (!csvPath || !fs.existsSync(csvPath)) return null;
  const lines = fs.readFileSync(csvPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',').map(s => s.trim().replace(/^﻿/, ''));
  const ci = head.indexOf('Close');
  if (ci < 0) return null;
  for (let i = lines.length - 1; i >= 1; i--) {
    const c = lines[i].split(',');
    if (String(c[0]).slice(0, 10) === date) {
      const v = Number(c[ci]);
      return Number.isFinite(v) ? v : null;
    }
  }
  return null;
}

/** วันของข้อมูล investor-type ตาม Settrade (ไม่มี = null) */
export function investorDate(json) {
  // Settrade: oneday.asOfDate = '2026-12-14T00:00:00+07:00' (ตอนเย็นยังเป็นวันทำการก่อนหน้าได้)
  const v = json?.oneday?.asOfDate ?? json?.oneday?.endDate ?? null;
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
}

/** วันของราคา SET100 (composition ของ Settrade ถ้ามี · ไม่งั้นเวลาตลาดของ Yahoo ^SET.BK) */
export function impactDate(rawComposition, yahooMarketTime) {
  // Settrade: indexInfos[0].marketDateTime = '2026-12-15T16:39:56.79+07:00' (เวลาไทย)
  const info = Array.isArray(rawComposition?.indexInfos) ? rawComposition.indexInfos[0] : null;
  const v = info?.marketDateTime ?? null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (Number.isFinite(yahooMarketTime) && yahooMarketTime > 0) return bkkDate(new Date(yahooMarketTime * 1000));
  return null;
}

/** สร้าง snapshot (ไม่เขียนไฟล์) · now = Date · nonTrading = ธงจาก pipeline */
export async function buildSnapshot({ now = new Date(), setIndexCsv = null, nonTrading = false } = {}) {
  const {
    computeIndexImpact, fetchSET100, fetchSETIndexWithTime, fetchSetTotalMarketCap, fetchSupplementalStocks, mergeStocks,
    IMPACT_FORMULA, SUPPLEMENTAL, SET100_SHARE_OF_SET, TOTAL_MCAP_SOURCE_REAL,
  } = await lib('indexImpact.ts');
  const { fetchInvestorTypeSummary, parseInvestorTypeSummary, INVESTOR_LABEL_TH } = await lib('investorType.ts');
  const { isSetTradingDay } = await lib('setHolidays.ts');

  const today = bkkDate(now);
  const latest = latestTradingDay(today, isSetTradingDay);
  const flags = [];
  const warnings = [];
  const out = {
    generated_at: bkkIso(now),
    format: FORMAT,
    source: {
      stocks: 'settrade SET100 composition (+ THAI: settrade profile + yahoo THAI.BK)',
      total_set_mcap: 'settrade composition of the 8 SET industry groups (sum prior x listed share) · fallback SET100 mcap / 0.82',
      set_index: 'yahoo ^SET.BK',
      set_index_check: 'data_engine SET_INDEX.csv (TradingView)',
      investor_type: 'settrade investor-type-summary',
      code: 'stockdesk lib/indexImpact.ts + lib/investorType.ts (scripts/save-index-impact.mjs)',
    },
    flags,
    warnings,
    impact: null,
    investor_type: null,
  };
  if (nonTrading || !isSetTradingDay(today)) {
    flags.push('not_trading_day');
    warnings.push(`${today} ตลาดไม่เปิด — ไม่เขียนทับไฟล์ล่าสุด และไม่เก็บ history`);
    return out;
  }

  // ── impact
  const fetchedAt = new Date();
  const [set100, supplemental, setRes] = await Promise.all([fetchSET100(), fetchSupplementalStocks(), fetchSETIndexWithTime()]);
  const stocks = mergeStocks(set100?.stocks ?? null, supplemental);
  const setIndex = setRes.index;
  // มูลค่าตลาดรวมจริง: 8 กลุ่ม ทีละกลุ่ม ใช้ cookie เดียวกับ SET100 (≤ 9 คำขอ) · ไม่ครบ = null → ÷ 0.82
  const realTotal = stocks.length > 0 ? await fetchSetTotalMarketCap(set100?.cookie) : null;
  if (stocks.length === 0 || !(setIndex.current > 0)) {
    flags.push('impact_failed');
    warnings.push(stocks.length === 0 ? 'ดึง SET100 จาก Settrade ไม่ได้' : 'ดึงดัชนี SET จาก Yahoo ไม่ได้');
  } else {
    const res = computeIndexImpact(stocks, setIndex, realTotal);
    const isReal = res.totalSETMarketCapSource === TOTAL_MCAP_SOURCE_REAL;
    const set100Syms = new Set((set100?.stocks ?? []).map(s => s.symbol));
    const net = res.rows.reduce((a, x) => a + x.impactRaw, 0);
    const netSupp = res.rows.filter(x => !set100Syms.has(x.ticker) && SUPPLEMENTAL.includes(x.ticker)).reduce((a, x) => a + x.impactRaw, 0);
    const date = impactDate(set100?.raw, setRes.marketTime);
    const csvClose = date ? csvCloseOn(setIndexCsv, date) : null;
    const match = csvClose != null && Math.abs(csvClose - setIndex.current) <= 0.011;
    out.impact = {
      date,
      snapshot_at: bkkIso(fetchedAt),
      formula: IMPACT_FORMULA,
      set_close: r(setIndex.current, 2),
      set_prev_close: r(setIndex.prevClose, 2),
      set_chg_pts: r(setIndex.change, 2),
      set_chg_pct: r(setIndex.changePercent, 4),
      set_close_check: { set_index_csv_close: csvClose, match },
      set100_mcap_thb: r(res.set100MarketCap, 2),
      total_set_mcap_thb: r(res.totalSETMarketCap, 2),
      // เพิ่มเติม (format ยัง 1): ผลรวม 8 กลุ่มอุตสาหกรรม = 'settrade_sector_composition_sum'
      // · ดึงไม่ครบ → ค่าประมาณ SET100 mcap ÷ 0.82 = 'estimate_set100_div_0.82' (group-rotation เตือนเมื่อขึ้นต้น estimate)
      total_set_mcap_source: res.totalSETMarketCapSource,
      total_set_n_stocks: res.totalSETNStocks,
      n_stocks: res.rows.length,
      // เพิ่มเติม (นอก schema · เพิ่มอย่างเดียว): จำนวนที่อยู่ใน SET100 จริง + หุ้นเสริมที่รวมใน stocks / net
      n_set100: res.rows.filter(x => set100Syms.has(x.ticker)).length,
      supplemental: res.rows.filter(x => !set100Syms.has(x.ticker) && SUPPLEMENTAL.includes(x.ticker)).map(x => x.ticker),
      net_impact_set100: r(net, 4),
      // เพิ่มเติม: ส่วนของหุ้นเสริม (THAI ถ้าไม่อยู่ใน SET100) ที่รวมอยู่ใน net_impact_set100 · ไม่มี = 0
      net_impact_supplemental: r(netSupp, 4),
      residual_pts: r(setIndex.change - net, 4),
      residual_note: isReal
        ? 'residual_pts = ผลของหุ้นนอก SET100 (+ ปัดเศษ)'
        : `residual_pts รวมผลของค่าประมาณ ${SET100_SHARE_OF_SET} ไม่ใช่เฉพาะหุ้นนอก SET100`,
      stocks: res.rows.map(x => ({
        ticker: x.ticker, sector: x.sector, close: x.price, prev_close: x.prior,
        chg: r(x.priceChange, 4), pct: r(x.pctChange, 4), impact_pts: x.impact,
      })),
      sectors: res.sectorImpacts.map(s => ({ sector: s.sector, impact_pts: s.impact, n: s.stockCount })),
    };
    if (!date) warnings.push('ไม่รู้วันของราคา SET100 (Settrade / Yahoo ไม่ส่งวันที่)');
    if (date !== latest) { flags.push('impact_stale'); warnings.push(`impact.date ${date} ≠ วันซื้อขายล่าสุด ${latest}`); }
    if (!match) {
      flags.push('set_close_mismatch');
      warnings.push(csvClose == null
        ? `SET_INDEX.csv ไม่มีราคาปิดวันที่ ${date} — เทียบ set_close ไม่ได้`
        : `SET จาก Yahoo ${setIndex.current} ≠ SET_INDEX.csv ${csvClose}`);
    }
    if (out.impact.n_set100 < 95) { flags.push('incomplete_set100'); warnings.push(`SET100 มี ${out.impact.n_set100} ตัว (< 95)`); }
  }

  // ── investor type
  const invAt = new Date();
  const got = await fetchInvestorTypeSummary();
  const parsed = got.ok ? parseInvestorTypeSummary(got.json) : { error: got.error };
  if ('error' in parsed) {
    flags.push('investor_failed');
    warnings.push(`investor-type: ${parsed.error}`);
  } else {
    const date = investorDate(got.json);
    out.investor_type = {
      date,
      snapshot_at: bkkIso(invAt),
      unit: 'million_thb',
      groups: parsed.rows.map(g => ({ type: g.type, label_th: INVESTOR_LABEL_TH[g.type], buy: r(g.buy, 2), sell: r(g.sell, 2), net: r(g.net, 2) })),
    };
    if (date !== latest) { flags.push('investor_stale'); warnings.push(`investor_type.date ${date} ≠ วันซื้อขายล่าสุด ${latest}`); }
  }
  if (out.impact && out.investor_type && out.impact.date !== out.investor_type.date) {
    flags.push('date_mismatch');
    warnings.push(`impact.date ${out.impact.date} ≠ investor_type.date ${out.investor_type.date}`);
  }
  return out;
}

function argOf(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
}

export async function main(argv = process.argv.slice(2)) {
  const outPath = argOf(argv, '--out');
  if (!outPath) { console.log('usage: --out <path> [--set-index-csv <csv>] [--non-trading] [--now <ISO>]'); return 0; }
  const nowArg = argOf(argv, '--now');
  try {
    const snap = await buildSnapshot({
      now: nowArg ? new Date(nowArg) : new Date(),
      setIndexCsv: argOf(argv, '--set-index-csv'),
      nonTrading: argv.includes('--non-trading'),
    });
    if (snap.flags.includes('not_trading_day')) {
      console.log(`[index_impact] ${snap.warnings.join(' · ')}`);
      return 0;
    }
    if (!snap.impact && !snap.investor_type) {
      console.log(`[index_impact] ดึงไม่ได้ทั้งสองส่วน — ไม่เขียนทับไฟล์เดิม · ${snap.warnings.join(' · ')}`);
      return 0;
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tmp = `${outPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snap, null, 1) + '\n', 'utf-8');
    fs.renameSync(tmp, outPath);
    console.log(`[index_impact] เขียน ${outPath} · impact ${snap.impact?.date ?? 'null'} n=${snap.impact?.n_stocks ?? 0}`
      + ` · investor ${snap.investor_type?.date ?? 'null'} · flags [${snap.flags.join(', ')}]`);
  } catch (e) {
    console.log(`::warning::index_impact snapshot ล้ม: ${e?.name ?? 'Error'}: ${e?.message ?? e}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
