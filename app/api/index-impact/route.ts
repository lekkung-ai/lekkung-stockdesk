// /api/index-impact — สดระหว่างวัน · ดึง + สูตรอยู่ที่ lib/indexImpact.ts (ชุดเดียวกับ snapshot หลังตลาดปิด)
import {
  computeIndexImpact, fetchSET100, fetchSETIndexWithTime, fetchSetTotalMarketCapCached, fetchSupplementalStocks, mergeStocks,
} from '@/lib/indexImpact';

export interface StockImpact {
  ticker: string;
  company: string;
  price: number;
  priceChange: number;
  pctChange: number;
  impact: number;
}

export interface SectorImpact {
  sector: string;
  impact: number;
  stockCount: number;
}

export async function GET() {
  const [set100, supplemental, setIndexRes] = await Promise.all([
    fetchSET100(),
    fetchSupplementalStocks(),
    fetchSETIndexWithTime(),
  ]);
  const setIndex = setIndexRes.index;

  // Merge supplemental stocks that aren't already covered by SET100
  const stocks = mergeStocks(set100?.stocks ?? null, supplemental);

  if (stocks.length === 0) {
    return Response.json(
      { error: 'upstream_unavailable', gainers: [], losers: [], sectorImpacts: [] },
      { status: 503 }
    );
  }

  // มูลค่าตลาดรวมจริง (8 กลุ่ม · จำใน memory 1 ชม.) · ไม่ครบ → สูตรเดิม ÷ 0.82 (source ขึ้นต้น estimate)
  const realTotal = await fetchSetTotalMarketCapCached(set100?.cookie);
  const { set100MarketCap, totalSETMarketCap, totalSETMarketCapSource, rows, sectorImpacts } =
    computeIndexImpact(stocks, setIndex, realTotal);
  const impacts: StockImpact[] = rows.map(r => ({
    ticker: r.ticker, company: r.company, price: r.price, priceChange: r.priceChange, pctChange: r.pctChange, impact: r.impact,
  }));

  // ทุกตัวที่คิดได้ ไม่ใช่แค่ 10 ตัวแรก
  const netImpact = rows.reduce((s, r) => s + r.impactRaw, 0);
  const gainers = impacts.filter(x => x.impact > 0).slice(0, 10);
  const losers  = impacts.filter(x => x.impact < 0).reverse().slice(0, 10);

  return Response.json(
    { setIndex, set100MarketCap, totalSETMarketCap, totalSETMarketCapSource, netImpact, gainers, losers, sectorImpacts },
    { headers: { 'Cache-Control': 'public, max-age=120, stale-while-revalidate=60' } }
  );
}
