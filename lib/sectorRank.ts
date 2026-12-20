// อันดับกลุ่มย่อยของ /sector (แท็บ "อันดับ") — pure: ทุก input ส่งเข้ามา ไม่ import JSON · อ่านฟิลด์ทีละตัว (ไฟล์ pipeline เพิ่มฟิลด์ได้)
// ที่มาของตัวเลข (ไม่มีสูตรใหม่):
//   RS กลุ่ม / เปลี่ยน 5·20 วัน = sector_rs_history.json rs_series (ค่ากลาง RS หุ้นในกลุ่ม · pipeline คิดไว้แล้ว)
//   % เหนือ EMA50               = lib/sectorSummary (กฎเดิม ระดับ sector → ขยายเป็นระดับกลุ่มย่อย)
//   ผู้นำ                        = overview.json leaders.rows[].grp (นิยามการ์ด Overview)
//   หุ้นสภาพคล่อง (เกณฑ์จัดอันดับ) = overview.json groups.rows[].n / skipped[].n (นับแบบการ์ด Strength)
// SET กับ mai ไม่จัดอันดับรวมกัน: buildSectorRank คืนแยกตลาด · mai ไม่มีกลุ่มย่อย → ใช้ sector เป็นหน่วย (เหมือนการ์ด Overview)
import { inMinAdtv } from './liquidity';
import { computeSectorSummary, type SectorEntryInput, type SectorSummaryRow, type StageInput, type StageSplit } from './sectorSummary';

export type RankMarket = 'SET' | 'MAI';
export type RankSortKey = 'rs20' | 'rs5' | 'rs' | 'ema' | 'leaders' | 'name';
export const DEFAULT_MIN_LIQUID = 5;
/** เกณฑ์จัดอันดับของ mai (แยกจาก SET: เงินไหล / วอลุ่มไม่เท่ากัน) — จัดอันดับเมื่อมีหุ้น ADTV(MB) ≥ MAI_RANK_MIN_ADTV_MB อย่างน้อย MAI_RANK_MIN_MEMBERS ตัว
 *  ADTV = คอลัมน์ ADTV(MB) ตัวเดียวกับที่เว็บใช้ (lib/liquidity · market_stage.json) · SET ยังใช้เกณฑ์การ์ด Strength ใน overview.json */
export const MAI_RANK_MIN_ADTV_MB = 2;
export const MAI_RANK_MIN_MEMBERS = 3;

/** ข้อความเกณฑ์ใต้ตาราง — สร้างจากค่าคงที่ ไม่พิมพ์ตัวเลขตายตัว */
export function maiRuleText(): string {
  return `mai จัดอันดับเมื่อมีหุ้นมูลค่าซื้อขายเฉลี่ย ≥ ${MAI_RANK_MIN_ADTV_MB} ลบ. อย่างน้อย ${MAI_RANK_MIN_MEMBERS} ตัว · SET ใช้เกณฑ์การ์ด Strength`;
}

export interface RankMember {
  t: string;
  rs: number | null;
  stage: string | null;
  above: boolean | null; // ราคาปิดเหนือ EMA50 (null = ไม่มีข้อมูล)
  leader: boolean;
  // ตารางรายชื่อในกลุ่ม (components/SectorMembersTable) — อ่านจากแถว market_stage ตรงๆ · ไม่มีค่า = null
  pe: number | null;
  pbv: number | null;
  roe: number | null; // % (market_stage เก็บเป็นสัดส่วน → ×100)
  adtv: number | null; // ADTV(MB) ล้านบาท/วัน
  dy: number | null; // Div_Yield (%) · 0 = ไม่จ่าย · ไฟล์เก่าไม่มีฟิลด์ = null
  payout: number | null; // Payout_Ratio (%) ปีงบล่าสุด · > 100 = จ่ายมากกว่ากำไร
  dyTv: boolean; // true = yield มาจาก TradingView (Settrade ไม่มี) · ไม่มีฟิลด์ / settrade = false
}

export interface RankGroup {
  key: string; // SET = ชื่อกลุ่มย่อย · MAI = 'mai · <sector>' (เหมือน grp ใน overview.json)
  name: string;
  market: RankMarket;
  sector: string;
  total: number; // สมาชิกใน sector_map (ไม่รวมกองทุน/REIT)
  liquid: number | null; // หุ้นสภาพคล่องแบบการ์ด Strength · null = ไม่มี overview.json
  ranked: boolean;
  rs: number | null;
  d5: number | null;
  d20: number | null;
  emaPct: number | null;
  emaAbove: number;
  emaDenom: number;
  leaders: number;
  members: RankMember[];
  pe: { median: number | null; n: number }; // ค่ากลาง PE ของทั้งกลุ่ม (lib/valuation medianPE · ไม่ขึ้นกับตัวกรองในตาราง)
  pbv: { median: number | null; n: number };
}

export interface RankSectorHead {
  sector: string;
  market: RankMarket;
  total: number;
  rs: number | null; // sector_rs.json rsScore (ตัวเลขเดิมของการ์ด)
  d5: number | null;
  d20: number | null;
  emaPct: number | null;
  emaAbove: number;
  emaDenom: number;
  stageSplit: StageSplit | null;
  pe: { median: number | null; n: number };
  pbv: { median: number | null; n: number };
  groupKeys: string[];
}

export interface SectorRankData {
  asOf: string | null;
  d5Date: string | null;
  d20Date: string | null;
  minLiquid: number;
  liquidKnown: boolean;
  markets: Record<RankMarket, { heads: RankSectorHead[]; groups: RankGroup[] }>;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' && x ? x : null);
const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
const numOrNull = (x: unknown, f: (v: number) => number = round2): number | null => { const v = num(x); return v == null ? null : f(v); };

/** ผลต่างของ rs_series ย้อน k วันทำการ (ล่าสุด − k วันก่อน) · ข้อมูลไม่พอ / null → null */
export function seriesChange(series: unknown, k: number): number | null {
  const s = arr(series);
  if (s.length <= k) return null;
  const a = num(s[s.length - 1]);
  const b = num(s[s.length - 1 - k]);
  return a == null || b == null ? null : round1(a - b);
}

export function seriesLast(series: unknown): number | null {
  const s = arr(series);
  return s.length ? num(s[s.length - 1]) : null;
}

/** 'mai · Agro' / 'mai ? Agro' (ตัวคั่นต่างกันได้) → 'mai · Agro' · ชื่ออื่นคงเดิม */
export function normGroupKey(g: string): string {
  const m = /^mai\W+(.+)$/u.exec(g.trim());
  return m ? `mai · ${m[1]}` : g.trim();
}

/** จัดอันดับได้ = หุ้นสภาพคล่อง ≥ minLiquid (ไม่มี overview → นับสมาชิกทั้งหมดแทน) */
export function isRanked(liquid: number | null, total: number, minLiquid = DEFAULT_MIN_LIQUID): boolean {
  return (liquid ?? total) >= minLiquid;
}

/** เรียงกลุ่มของตลาดเดียว: จัดอันดับได้ก่อน (ตามคีย์ · null ท้าย) แล้วกลุ่มที่ไม่จัดอันดับ (เรียงด้วยคีย์เดียวกัน) · rank เริ่ม 1 ใหม่ทุกครั้งที่เรียก */
export function rankGroups<T extends RankGroup>(groups: T[], key: RankSortKey, dir: 'asc' | 'desc'): { g: T; rank: number | null }[] {
  const val = (g: RankGroup): number | string | null => {
    switch (key) {
      case 'rs20': return g.d20;
      case 'rs5': return g.d5;
      case 'rs': return g.rs;
      case 'ema': return g.emaPct;
      case 'leaders': return g.leaders;
      default: return g.name;
    }
  };
  const mul = dir === 'asc' ? 1 : -1;
  const cmp = (a: T, b: T) => {
    const x = val(a), y = val(b);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    if (typeof x === 'string' || typeof y === 'string') return mul * String(x).localeCompare(String(y));
    return mul * (x - y);
  };
  const ranked = groups.filter(g => g.ranked).sort(cmp);
  const rest = groups.filter(g => !g.ranked).sort(cmp);
  return [...ranked.map((g, i) => ({ g, rank: i + 1 as number | null })), ...rest.map(g => ({ g, rank: null as number | null }))];
}

/** แถว market_stage ที่ buildSectorRank อ่าน: ฟิลด์ Stage / ราคา เหมือนเดิม + ฟิลด์ที่ตารางรายชื่อใช้ */
export interface RankStageInput extends StageInput {
  PE_Ratio?: number | null;
  PBV?: number | null;
  ROE?: number | null;
  Div_Yield?: number | null;
  Payout_Ratio?: number | null;
  Div_Yield_Source?: string | null;
}

export interface RankInputs {
  history: unknown; // sector_rs_history.json
  sectorRs: unknown; // sector_rs.json
  overview: unknown; // overview.json
  rsRanking: unknown; // rs_ranking.json (array of {Ticker, RS_Rating})
  stages: RankStageInput[]; // market_stage.json rows (ต้องมี 'ADTV(MB)' ถึงจะนับสภาพคล่องของ mai)
  sectors: SectorEntryInput[]; // stockSectorEntries (ไม่รวมกองทุน/REIT)
  pe: (tickers: string[]) => { median: number | null; n: number };
  pbv: (tickers: string[]) => { median: number | null; n: number };
}

function readOverviewGroups(ov: unknown, leadersOut: Map<string, Set<string>>): { liquid: Map<string, number>; min: number } | null {
  if (!isObj(ov)) return null;
  const groups = isObj(ov.groups) ? ov.groups : null;
  const leaders = isObj(ov.leaders) ? ov.leaders : null;
  if (leaders) {
    for (const r of arr(leaders.rows)) {
      const ro = isObj(r) ? r : null;
      const t = str(ro?.t), g = str(ro?.grp);
      if (!ro || !t || !g) continue;
      const k = normGroupKey(g);
      leadersOut.set(k, (leadersOut.get(k) ?? new Set()).add(t));
    }
  }
  if (!groups) return null;
  const liquid = new Map<string, number>();
  for (const r of [...arr(groups.rows), ...arr(groups.skipped)]) {
    const ro = isObj(r) ? r : null;
    const g = str(ro?.g), n = num(ro?.n);
    if (ro && g && n != null) liquid.set(normGroupKey(g), n);
  }
  const min = isObj(groups.filter) ? num(groups.filter.min_members) : null;
  return { liquid, min: min ?? DEFAULT_MIN_LIQUID };
}

export function buildSectorRank(inp: RankInputs): SectorRankData {
  const hist = isObj(inp.history) ? inp.history : null;
  const dates = arr(hist?.dates).filter((d): d is string => typeof d === 'string');
  const histSectors = isObj(hist?.sectors) ? (hist?.sectors as Obj) : {};
  const sectorRsMap = isObj(inp.sectorRs) && isObj(inp.sectorRs.sectors) ? (inp.sectorRs.sectors as Obj) : {};
  const leaderSets = new Map<string, Set<string>>();
  const ovg = readOverviewGroups(inp.overview, leaderSets);
  const minLiquid = ovg?.min ?? DEFAULT_MIN_LIQUID;

  const rsOf = new Map<string, number>();
  for (const r of arr(inp.rsRanking)) {
    const ro = isObj(r) ? r : null;
    const t = str(ro?.Ticker), v = num(ro?.RS_Rating);
    if (ro && t && v != null) rsOf.set(t, v);
  }
  const stageOf = new Map(inp.stages.map(s => [s.Ticker, s]));
  const allLeaders = new Set([...leaderSets.values()].flatMap(s => [...s]));

  const members = (tickers: string[]): RankMember[] =>
    tickers
      .map(t => {
        const s = stageOf.get(t);
        const above = s && typeof s.Price === 'number' && typeof s.EMA50 === 'number' ? s.Price > s.EMA50 : null;
        return {
          t, rs: rsOf.get(t) ?? null, stage: s?.Stage ?? null, above, leader: allLeaders.has(t),
          pe: numOrNull(s?.PE_Ratio), pbv: numOrNull(s?.PBV), roe: numOrNull(s?.ROE, v => round2(v * 100)), adtv: numOrNull(s?.['ADTV(MB)']),
          dy: numOrNull(s?.Div_Yield), payout: numOrNull(s?.Payout_Ratio), dyTv: s?.Div_Yield_Source === 'tradingview',
        };
      })
      .sort((a, b) => (b.rs ?? -1) - (a.rs ?? -1) || a.t.localeCompare(b.t));

  const stageInputs = { sectors: inp.sectors, quotes: null, rs: null, flow: null, stages: inp.stages };
  const out: SectorRankData['markets'] = { SET: { heads: [], groups: [] }, MAI: { heads: [], groups: [] } };

  for (const market of ['SET', 'MAI'] as RankMarket[]) {
    const mk = market === 'SET' ? 'SET' : 'MAI';
    const histM = isObj(histSectors[mk]) ? (histSectors[mk] as Obj) : {};
    const sectorRows = new Map<string, SectorSummaryRow>(computeSectorSummary(market, stageInputs, 'sector').map(r => [r.name, r]));
    const subRows = new Map<string, SectorSummaryRow>(market === 'SET' ? computeSectorSummary(market, stageInputs, 'subsector').map(r => [r.name, r]) : []);

    const sectorNames = [...new Set(inp.sectors.filter(e => e.market === market).map(e => e.sector))];
    for (const sector of sectorNames) {
      const node = isObj(histM[sector]) ? (histM[sector] as Obj) : null;
      const srow = sectorRows.get(sector);
      const entries = inp.sectors.filter(e => e.market === market && e.sector === sector);
      const tickers = entries.flatMap(e => e.tickers);
      const rsRaw = isObj(sectorRsMap[mk]) ? (sectorRsMap[mk] as Obj)[sector] : null;
      const groupKeys: string[] = [];

      if (market === 'SET') {
        const histSubs = isObj(node?.subsectors) ? (node?.subsectors as Obj) : {};
        for (const e of entries) {
          const sub = e.subsector ?? sector;
          const sn = isObj(histSubs[sub]) ? (histSubs[sub] as Obj) : null;
          const r = subRows.get(sub);
          const liquid = ovg ? ovg.liquid.get(sub) ?? 0 : null;
          groupKeys.push(sub);
          out.SET.groups.push({
            key: sub, name: sub, market, sector, total: e.tickers.length, liquid, ranked: isRanked(liquid, e.tickers.length, minLiquid),
            rs: seriesLast(sn?.rs_series), d5: seriesChange(sn?.rs_series, 5), d20: seriesChange(sn?.rs_series, 20),
            emaPct: r?.emaPct ?? null, emaAbove: r?.emaAbove ?? 0, emaDenom: r?.emaDenom ?? 0,
            leaders: leaderSets.get(sub)?.size ?? 0, members: members(e.tickers),
            pe: inp.pe(e.tickers), pbv: inp.pbv(e.tickers),
          });
        }
      } else {
        const key = `mai · ${sector}`;
        // mai: เกณฑ์แยก — นับหุ้นที่ ADTV(MB) ≥ MAI_RANK_MIN_ADTV_MB (ไม่ดู overview.json)
        const liquid = tickers.filter(t => inMinAdtv(stageOf.get(t)?.['ADTV(MB)'], MAI_RANK_MIN_ADTV_MB)).length;
        groupKeys.push(key);
        out.MAI.groups.push({
          key, name: `mai · ${sector}`, market, sector, total: tickers.length, liquid, ranked: liquid >= MAI_RANK_MIN_MEMBERS,
          rs: seriesLast(node?.rs_series), d5: seriesChange(node?.rs_series, 5), d20: seriesChange(node?.rs_series, 20),
          emaPct: srow?.emaPct ?? null, emaAbove: srow?.emaAbove ?? 0, emaDenom: srow?.emaDenom ?? 0,
          leaders: leaderSets.get(key)?.size ?? 0, members: members(tickers),
          pe: inp.pe(tickers), pbv: inp.pbv(tickers),
        });
      }

      out[market].heads.push({
        sector, market, total: tickers.length,
        rs: isObj(rsRaw) ? num(rsRaw.rsScore) : null,
        d5: seriesChange(node?.rs_series, 5), d20: seriesChange(node?.rs_series, 20),
        emaPct: srow?.emaPct ?? null, emaAbove: srow?.emaAbove ?? 0, emaDenom: srow?.emaDenom ?? 0,
        stageSplit: srow?.stageSplit ?? null,
        pe: inp.pe(tickers), pbv: inp.pbv(tickers), groupKeys,
      });
    }
  }
  return {
    asOf: dates.length ? dates[dates.length - 1] : null,
    d5Date: dates.length > 5 ? dates[dates.length - 6] : null,
    d20Date: dates.length > 20 ? dates[dates.length - 21] : null,
    minLiquid, liquidKnown: ovg != null, markets: out,
  };
}
