// แรงซื้อขายตามประเภทนักลงทุน (Settrade investor-type-summary) — ชุดเดียวของ
//   · app/api/investor-type/route.ts (หน้าเว็บ) · scripts/save-index-impact.mjs (snapshot investor_type)
// ไม่มี import · syntax ลบ type ได้ตรงๆ (Node --experimental-strip-types โหลดจาก .mjs ได้)

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** ลำดับคงที่ + ชื่อไทย (เหมือนหน้าเว็บเดิม) */
export const INVESTOR_TYPES = ['institution', 'foreign', 'proprietary', 'individual'] as const;
export type InvestorTypeKey = (typeof INVESTOR_TYPES)[number];
export const INVESTOR_LABEL_TH: Record<InvestorTypeKey, string> = {
  institution: 'สถาบัน',
  foreign: 'ต่างประเทศ',
  proprietary: 'บัญชีบล.',
  individual: 'รายย่อย',
};

export interface InvestorRow { type: InvestorTypeKey; buy: number; sell: number; net: number } // ล้านบาท ไม่ปัด

export async function getInvestorSessionCookie(): Promise<string> {
  try {
    const res = await fetch(
      'https://www.settrade.com/th/equities/market-data/historical-report/investor-type',
      {
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    const rawCookies: string[] =
      typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : (res.headers.get('set-cookie') ?? '').split(/,(?=\s*\w+=)/);
    return rawCookies
      .map((raw: string) => raw.split(';')[0].trim())
      .filter(Boolean)
      .join('; ');
  } catch {
    return '';
  }
}

export type InvestorFetch =
  | { ok: true; json: unknown }
  | { ok: false; error: string };

/** JSON ดิบของ investor-type-summary · error = session_failed / upstream_<status> / fetch_failed */
export async function fetchInvestorTypeSummary(): Promise<InvestorFetch> {
  const cookie = await getInvestorSessionCookie();
  if (!cookie) return { ok: false, error: 'session_failed' };
  try {
    const res = await fetch(
      'https://www.settrade.com/api/set/market/set/investor-type-summary',
      {
        headers: {
          'User-Agent': UA,
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8',
          Referer: 'https://www.settrade.com/th/equities/market-data/historical-report/investor-type',
          Cookie: cookie,
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return { ok: false, error: `upstream_${res.status}` };
    return { ok: true, json: await res.json() };
  } catch {
    return { ok: false, error: 'fetch_failed' };
  }
}

/** วันที่ของตัวเลข oneday ('YYYY-MM-DD') ตามที่ Settrade ส่งมา · ไม่มี / อ่านไม่ออก = null */
export function investorAsOf(json: unknown): string | null {
  const raw = (json as { oneday?: { asOfDate?: unknown } } | null)?.oneday?.asOfDate;
  return typeof raw === 'string' ? /^\d{4}-\d{2}-\d{2}(?=T|$)/.exec(raw)?.[0] ?? null : null;
}

/** oneday.investors → แถวตามลำดับคงที่ · ไม่มีข้อมูล = no_data · น้อยกว่า 3 กลุ่ม = incomplete_data */
export function parseInvestorTypeSummary(json: unknown): { rows: InvestorRow[] } | { error: 'no_data' | 'incomplete_data' } {
  const investors: unknown = (json as { oneday?: { investors?: unknown } } | null)?.oneday?.investors ?? [];
  if (!Array.isArray(investors) || investors.length === 0) return { error: 'no_data' };
  const rows: InvestorRow[] = [];
  for (const item of investors) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const key = String(d.type ?? '').toLowerCase() as InvestorTypeKey;
    if (!INVESTOR_TYPES.includes(key)) continue;
    const buy = typeof d.buyValue === 'number' ? d.buyValue / 1_000_000 : 0;
    const sell = typeof d.sellValue === 'number' ? d.sellValue / 1_000_000 : 0;
    const net = typeof d.netValue === 'number' ? d.netValue / 1_000_000 : buy - sell;
    rows.push({ type: key, buy, sell, net });
  }
  if (rows.length < 3) return { error: 'incomplete_data' };
  rows.sort((a, b) => INVESTOR_TYPES.indexOf(a.type) - INVESTOR_TYPES.indexOf(b.type));
  return { rows };
}
