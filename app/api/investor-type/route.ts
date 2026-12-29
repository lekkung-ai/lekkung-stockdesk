// /api/investor-type — ดึง + แปลงอยู่ที่ lib/investorType.ts (ชุดเดียวกับ snapshot index_impact.json)
import { fetchInvestorTypeSummary, INVESTOR_LABEL_TH, investorAsOf, parseInvestorTypeSummary } from '@/lib/investorType';

export interface InvestorGroup {
  type: string;
  buy: number;   // million baht
  sell: number;  // million baht
  net: number;   // million baht
}

export async function GET() {
  const got = await fetchInvestorTypeSummary();
  if (!got.ok) {
    return Response.json({ data: null, error: got.error });
  }
  try {
    const parsed = parseInvestorTypeSummary(got.json);
    if ('error' in parsed) {
      return Response.json({ data: null, error: parsed.error });
    }
    const groups: InvestorGroup[] = parsed.rows.map(r => ({ type: INVESTOR_LABEL_TH[r.type], buy: r.buy, sell: r.sell, net: r.net }));
    return Response.json(
      { data: groups, date: investorAsOf(got.json) },
      { headers: { 'Cache-Control': 'public, max-age=900, stale-while-revalidate=300' } }
    );
  } catch {
    return Response.json({ data: null, error: 'fetch_failed' });
  }
}
