// Index impact (จุดดัชนี SET ที่หุ้นแต่ละตัวดัน / ถ่วง) — ชุดเดียวของทั้งระบบ
//   · app/api/index-impact/route.ts (หน้าเว็บ สดระหว่างวัน)
//   · scripts/save-index-impact.mjs (snapshot หลังตลาดปิด → data/scans/index_impact.json · schema format 1)
// ห้ามคิดสูตรนี้ซ้ำที่อื่น (รวม Python) · ไฟล์นี้ไม่มี import และใช้แต่ syntax ที่ลบ type ได้ตรงๆ
// เพื่อให้ Node (--experimental-strip-types) โหลดได้ตรงจาก .mjs ใน CI โดยไม่ต้อง build
// ย้ายจาก route.ts เดิม (2026-12-17) โดยไม่เปลี่ยนพฤติกรรม: output ของ route ต้องเท่าเดิมทุกค่า (parity test ใน scratch)

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const YAHOO_HEADERS = {
  'User-Agent': UA,
  Accept: 'application/json',
  Referer: 'https://finance.yahoo.com',
};

/** fallback เท่านั้น: ใช้เมื่อดึงมูลค่าตลาดรวมจริง (8 กลุ่มอุตสาหกรรม) ไม่ครบ → total ≈ SET100 mcap ÷ 0.82
 *  (ข้อมูลจริง 17 ธ.ค. 2026: SET100 ≈ 75% ของ SET ทั้งตลาด → ÷ 0.82 ทำให้ impact สูงเกินราว 9%) */
export const SET100_SHARE_OF_SET = 0.82;

/** 8 กลุ่มอุตสาหกรรมของตลาด SET (ไม่รวม mai) · รวมกันครบ = หุ้นทุกตัวในตลาด SET (รวมกองทุนอสังหาฯ/REIT/IFF —
 *  ด่านตรวจ 17 ธ.ค.: รวมทุกตัว Σimpact −1.680 vs SET −1.69 · ตัดกองทุนออก −1.494 → ดัชนี SET นับกองทุนด้วย) */
export const SET_INDUSTRY_GROUPS = ['AGRO', 'CONSUMP', 'FINCIAL', 'INDUS', 'PROPCON', 'RESOURC', 'SERVICE', 'TECH'];

export const TOTAL_MCAP_SOURCE_REAL = 'settrade_sector_composition_sum';
export const TOTAL_MCAP_SOURCE_ESTIMATE = `estimate_set100_div_${SET100_SHARE_OF_SET}`;

/** หุ้นนอก SET100 ที่ดันดัชนีมาก (THAI ~28B หุ้นหลังฟื้นฟูกิจการ · Settrade ไม่นับใน SET100 แต่อยู่ใน SET) */
export const SUPPLEMENTAL = ['THAI'];

export const IMPACT_FORMULA = 'impact_pts = chg × listed_share × set_close ÷ total_set_mcap';

// ── Settrade cookie ───────────────────────────────────────────────────────────

export async function getSettradeCookie(): Promise<string> {
  try {
    const res = await fetch('https://www.settrade.com/th/home', {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8',
      },
    });
    const raw: string[] =
      typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : (res.headers.get('set-cookie') ?? '').split(/,(?=\s*\w+=)/);
    return raw.map(c => c.split(';')[0].trim()).filter(Boolean).join('; ');
  } catch {
    return '';
  }
}

// ── Settrade SET100 stock data ────────────────────────────────────────────────

export interface SettradeStock {
  symbol: string;
  nameEN: string;
  prior: number;      // previous close price
  last: number;       // current price
  change: number;     // last - prior
  percentChange: number;
  listedShare: number; // total listed shares (จำนวนหุ้นจดทะเบียนชำระแล้ว)
  marketCap: number;   // prior × listedShare (previous day market cap)
  sectorName: string;
}

/** แถว composition.stockInfos ของ Settrade → SettradeStock (ไม่มี / ไม่ใช่ list → null) */
export function parseSet100Composition(json: unknown): SettradeStock[] | null {
  const list = (json as { composition?: { stockInfos?: unknown } } | null)?.composition?.stockInfos;
  if (!Array.isArray(list) || list.length === 0) return null;
  return list.map((s: Record<string, unknown>) => ({
    symbol:         String(s.symbol ?? ''),
    nameEN:         String(s.nameEN ?? s.symbol ?? ''),
    prior:          Number(s.prior ?? 0),
    last:           Number(s.last ?? 0),
    change:         Number(s.change ?? 0),
    percentChange:  Number(s.percentChange ?? 0),
    listedShare:    Number(s.listedShare ?? 0),
    marketCap:      Number(s.marketCap ?? 0),
    sectorName:     String(s.sectorName ?? ''),
  }));
}

function settradeApiHeaders(index: string, cookie: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': UA,
    Accept: '*/*',
    'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8',
    'Content-Type': 'application/json',
    Referer: `https://www.settrade.com/th/equities/quote/${index}/composition`,
    Origin: 'https://www.settrade.com',
  };
  if (cookie) headers['Cookie'] = cookie;
  return headers;
}

/** SET100 composition จาก Settrade (ลอง 3 ครั้ง) · raw = JSON ดิบของครั้งที่สำเร็จ (ไว้บันทึกวันที่ของข้อมูล)
 *  · cookie = cookie ของครั้งที่สำเร็จ (ให้ fetchSetTotalMarketCap ใช้ต่อ ไม่ต้องขอใหม่) */
export async function fetchSET100(): Promise<{ stocks: SettradeStock[]; raw: unknown; cookie: string } | null> {
  const url = 'https://www.settrade.com/api/set/index/SET100/composition';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const cookie = await getSettradeCookie();
    const headers = settradeApiHeaders('SET100', cookie);
    try {
      const res = await fetch(url, { headers, next: { revalidate: 3600 } });
      if (res.ok) {
        const json = await res.json();
        const stocks = parseSet100Composition(json);
        if (stocks) return { stocks, raw: json, cookie };
      }
      if (attempt < 3) await new Promise(r => setTimeout(r, 600 * attempt));
    } catch {
      if (attempt < 3) await new Promise(r => setTimeout(r, 600 * attempt));
    }
  }
  return null;
}

// ── มูลค่าตลาดรวม SET จริง (ผลรวม 8 กลุ่มอุตสาหกรรม) ─────────────────────────

export interface SetTotalMarketCap {
  value: number;    // Σ prior × listedShare (มูลค่าตลาดของวันก่อน · ชุดเดียวกับ SET100 mcap ในสูตร)
  nStocks: number;  // จำนวนหุ้นที่รวม (ไม่ซ้ำ)
}

/** หุ้นใน composition ของกลุ่มอุตสาหกรรม (อยู่ใต้ subIndices[].stockInfos · บางกลุ่มอาจมี stockInfos ตรงๆ) · ไม่ใช่ list = null */
export function parseIndustryComposition(json: unknown): { symbol: string; prior: number; listedShare: number }[] | null {
  const comp = (json as { composition?: { stockInfos?: unknown; subIndices?: unknown } } | null)?.composition;
  if (!comp || typeof comp !== 'object') return null;
  const lists: unknown[] = [];
  if (Array.isArray(comp.stockInfos)) lists.push(...comp.stockInfos);
  if (Array.isArray(comp.subIndices)) {
    for (const sub of comp.subIndices as { stockInfos?: unknown }[]) {
      if (Array.isArray(sub?.stockInfos)) lists.push(...sub.stockInfos);
    }
  }
  if (lists.length === 0) return null;
  return lists.map(x => {
    const s = x as Record<string, unknown>;
    return { symbol: String(s.symbol ?? ''), prior: Number(s.prior ?? 0), listedShare: Number(s.listedShare ?? 0) };
  });
}

/** รวม composition ของทุกกลุ่ม → มูลค่าตลาดรวม · กลุ่มใดหาย/ว่าง → null (ห้ามรวมแบบขาดกลุ่ม) · หุ้นซ้ำข้ามกลุ่มนับครั้งเดียว */
export function sumIndustryMarketCap(byGroup: Record<string, unknown>, groups: string[] = SET_INDUSTRY_GROUPS): SetTotalMarketCap | null {
  const seen = new Set<string>();
  let value = 0;
  for (const g of groups) {
    const rows = parseIndustryComposition(byGroup[g]);
    if (!rows) return null;
    for (const r of rows) {
      if (!r.symbol || seen.has(r.symbol)) continue;
      if (!(r.prior > 0) || !(r.listedShare > 0)) continue; // ไม่มีราคาก่อนหน้า / จำนวนหุ้น = คิดมูลค่าไม่ได้
      seen.add(r.symbol);
      value += r.prior * r.listedShare;
    }
  }
  return value > 0 ? { value, nStocks: seen.size } : null;
}

/** ดึง composition 8 กลุ่ม ทีละกลุ่ม · คำขอ Settrade รวมไม่เกิน maxRequests (9 = 8 กลุ่ม + retry 1 ·
 *  ถ้าไม่ส่ง cookie มา การขอ cookie นับเป็น 1 คำขอ) · ไม่ครบทุกกลุ่ม = null → ผู้เรียกใช้ fallback ÷ 0.82 */
export async function fetchSetTotalMarketCap(cookie?: string, maxRequests = 9): Promise<SetTotalMarketCap | null> {
  let used = 0;
  let ck = cookie ?? '';
  if (cookie === undefined) { ck = await getSettradeCookie(); used++; }
  const byGroup: Record<string, unknown> = {};
  for (const g of SET_INDUSTRY_GROUPS) {
    let ok = false;
    while (!ok && used < maxRequests) {
      used++;
      try {
        const res = await fetch(`https://www.settrade.com/api/set/index/${g}/composition`, {
          headers: settradeApiHeaders(g, ck), next: { revalidate: 3600 },
        });
        if (res.ok) {
          const json = await res.json();
          if (parseIndustryComposition(json)) { byGroup[g] = json; ok = true; }
        }
      } catch { /* ลองใหม่ถ้ายังเหลือโควตา */ }
    }
    if (!ok) return null;
  }
  return sumIndustryMarketCap(byGroup);
}

// หน้าเว็บ (/api/index-impact) เรียกทุกคำขอ → จำผลไว้ใน memory ของ instance (สำเร็จ 1 ชม. · ล้ม 10 นาที)
// มูลค่ารวมเป็นของวันก่อน (prior × listedShare) จึงไม่เปลี่ยนระหว่างวัน · snapshot หลังปิดตลาดไม่ใช้ cache นี้
const TOTAL_CACHE_OK_MS = 60 * 60 * 1000;
const TOTAL_CACHE_FAIL_MS = 10 * 60 * 1000;
let totalCache: { at: number; value: SetTotalMarketCap | null } | null = null;

export async function fetchSetTotalMarketCapCached(cookie?: string, now: number = Date.now()): Promise<SetTotalMarketCap | null> {
  if (totalCache) {
    const ttl = totalCache.value ? TOTAL_CACHE_OK_MS : TOTAL_CACHE_FAIL_MS;
    if (now - totalCache.at < ttl) return totalCache.value;
  }
  const value = await fetchSetTotalMarketCap(cookie);
  totalCache = { at: now, value };
  return value;
}

// ── Supplemental stocks not in SET100 but with high SET-index impact ─────────

export async function fetchSupplementalStocks(): Promise<SettradeStock[]> {
  const cookie = await getSettradeCookie();
  const results: SettradeStock[] = [];

  await Promise.all(
    SUPPLEMENTAL.map(async symbol => {
      try {
        // listedShare from Settrade profile
        const profileRes = await fetch(
          `https://www.settrade.com/api/set/stock/${symbol}/profile`,
          {
            headers: {
              'User-Agent': UA,
              Accept: '*/*',
              Referer: `https://www.settrade.com/th/equities/quote/${symbol}/overview`,
              ...(cookie ? { Cookie: cookie } : {}),
            },
          }
        );
        if (!profileRes.ok) return;
        const profile = await profileRes.json();
        const listedShare = Number(profile.listedShare ?? 0);
        if (listedShare <= 0) return;
        const sectorName = String(profile.sector ?? 'OTHER');

        // price / change from Yahoo Finance
        const yRes = await fetch(
          `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}.BK?interval=1d&range=2d`,
          { headers: YAHOO_HEADERS }
        );
        if (!yRes.ok) return;
        const yJson = await yRes.json();
        const meta = yJson?.chart?.result?.[0]?.meta ?? {};
        const last  = Number(meta.regularMarketPrice ?? 0);
        const prior = Number(meta.chartPreviousClose ?? meta.previousClose ?? last);
        if (last <= 0) return;

        const change        = last - prior;
        const percentChange = prior > 0 ? (change / prior) * 100 : 0;
        const marketCap     = prior * listedShare;

        results.push({ symbol, nameEN: symbol, prior, last, change, percentChange, listedShare, marketCap, sectorName });
      } catch { /* skip on error */ }
    })
  );

  return results;
}

// ── Yahoo Finance — SET Index level ──────────────────────────────────────────

export interface SETIndexData {
  current: number;
  prevClose: number;
  change: number;
  changePercent: number;
}

/** ระดับ SET (Yahoo ^SET.BK) · marketTime = regularMarketTime (วินาที epoch) ไว้บอกวันของข้อมูล · ล้ม = 0 ทุกค่า */
export async function fetchSETIndexWithTime(): Promise<{ index: SETIndexData; marketTime: number | null }> {
  try {
    const url =
      'https://query2.finance.yahoo.com/v8/finance/chart/%5ESET.BK?interval=1d&range=2d';
    const res = await fetch(url, { headers: YAHOO_HEADERS });
    if (!res.ok) return { index: { current: 0, prevClose: 0, change: 0, changePercent: 0 }, marketTime: null };
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta ?? {};
    const current: number = meta.regularMarketPrice ?? 0;
    const prevClose: number = meta.chartPreviousClose ?? meta.previousClose ?? current;
    const change = current - prevClose;
    const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;
    const t = Number(meta.regularMarketTime);
    return { index: { current, prevClose, change, changePercent }, marketTime: Number.isFinite(t) && t > 0 ? t : null };
  } catch {
    return { index: { current: 0, prevClose: 0, change: 0, changePercent: 0 }, marketTime: null };
  }
}

// ── สูตร ─────────────────────────────────────────────────────────────────────

/** SET100 + หุ้นเสริมที่ยังไม่อยู่ใน SET100 (ลำดับ: SET100 ตามต้นทาง แล้วหุ้นเสริม) */
export function mergeStocks(set100: SettradeStock[] | null, supplemental: SettradeStock[]): SettradeStock[] {
  const set100Symbols = new Set((set100 ?? []).map(s => s.symbol));
  const extra = supplemental.filter(s => !set100Symbols.has(s.symbol));
  return [...(set100 ?? []), ...extra];
}

export interface ImpactRow {
  ticker: string;
  company: string;
  sector: string;      // sectorName ของ Settrade ตรงๆ ('OTHER' เมื่อว่าง · เหมือนแท็บรายกลุ่ม)
  price: number;       // last
  prior: number;
  priceChange: number;
  pctChange: number;
  impact: number;      // ปัด 4 ตำแหน่ง
  impactRaw: number;   // ไม่ปัด (ไว้รวม)
}

export interface SectorImpactRow { sector: string; impact: number; stockCount: number }

export interface IndexImpactResult {
  set100MarketCap: number;
  totalSETMarketCap: number;
  /** TOTAL_MCAP_SOURCE_REAL (ผลรวม 8 กลุ่ม) หรือ TOTAL_MCAP_SOURCE_ESTIMATE (÷ 0.82) */
  totalSETMarketCapSource: string;
  /** จำนวนหุ้นที่รวมเป็นมูลค่าตลาด (ทางประมาณ = จำนวนหุ้นที่ใช้คิด SET100 mcap) */
  totalSETNStocks: number;
  /** ทุกตัวที่คิดได้ เรียง impact มาก → น้อย */
  rows: ImpactRow[];
  sectorImpacts: SectorImpactRow[];
}

const r4 = (x: number): number => Math.round(x * 10000) / 10000;

/** Impact = (Last − Prior) × ListedShares × SET ปัจจุบัน ÷ Total SET MarketCap
 *  Total = มูลค่าตลาดรวมจริงจาก 8 กลุ่ม (realTotal) · ไม่มี → fallback SET100 mcap ÷ 0.82 */
export function computeIndexImpact(
  stocks: SettradeStock[], setIndex: SETIndexData, realTotal: SetTotalMarketCap | null = null,
): IndexImpactResult {
  // Total SET100 market cap (marketCap per stock from Settrade)
  const set100MarketCap = stocks.reduce((sum, s) => sum + s.marketCap, 0);
  const useReal = realTotal != null && realTotal.value > 0;
  const totalSETMarketCap = useReal ? realTotal.value : set100MarketCap / SET100_SHARE_OF_SET;
  const totalSETMarketCapSource = useReal ? TOTAL_MCAP_SOURCE_REAL : TOTAL_MCAP_SOURCE_ESTIMATE;
  const totalSETNStocks = useReal ? realTotal.nStocks : stocks.length;

  // Sector accumulator — computed in one pass alongside stock impacts
  const sectorAcc: Record<string, { impact: number; count: number }> = {};

  const rows: ImpactRow[] = stocks
    .map(s => {
      if (s.listedShare <= 0 || totalSETMarketCap <= 0 || setIndex.current <= 0) return null;

      // Official SET Impact formula:
      // Impact = (Last - Prior) × ListedShares × Current_SET_Index / Total_SET_MarketCap
      const impact = (s.change * s.listedShare * setIndex.current) / totalSETMarketCap;

      // Accumulate per sector
      const sec = s.sectorName || 'OTHER';
      if (!sectorAcc[sec]) sectorAcc[sec] = { impact: 0, count: 0 };
      sectorAcc[sec].impact += impact;
      sectorAcc[sec].count += 1;

      return {
        ticker:      s.symbol,
        company:     s.nameEN,
        sector:      sec,
        price:       s.last,
        prior:       s.prior,
        priceChange: s.change,
        pctChange:   s.percentChange,
        impact:      r4(impact),
        impactRaw:   impact,
      };
    })
    .filter((x): x is ImpactRow => x !== null);

  // Sort by impact descending
  rows.sort((a, b) => b.impact - a.impact);

  const sectorImpacts: SectorImpactRow[] = Object.entries(sectorAcc)
    .map(([sector, { impact, count }]) => ({
      sector,
      impact: r4(impact),
      stockCount: count,
    }))
    .sort((a, b) => b.impact - a.impact);

  return { set100MarketCap, totalSETMarketCap, totalSETMarketCapSource, totalSETNStocks, rows, sectorImpacts };
}
