// ตาราง "เทียบกลุ่ม" ของ /stock (components/PeerComparisonTable) — server ตัดเฉพาะแถวของกลุ่มเดียวกัน แล้วส่งเป็น prop
// ไฟล์นี้เป็น logic ล้วน ไม่ import ข้อมูล (ใช้ได้ทั้ง server / client / test)
import { shownStage } from '@/lib/stageConfirm';

export interface PeerSectorEntry { sector: string; subsector: string; tickers: string[] }

export interface PeerCombined {
  ticker: string;
  price: number;
  stage: string | null;
  rs_score: number | null;
  sepa: boolean;
  kell: boolean;
  breakout: boolean;
  growth_yoy?: number | null;
  growth_qoq?: number | null;
}

export interface PeerWeinstein {
  Ticker: string;
  PE_Ratio: number | null;
  ROE: number | null; // stored as a decimal fraction (0.48 = 48%)
  '52W_High': number | null;
}

/** แถวหนึ่งจากไฟล์สแกน (ราคาสด / %1D / ห่างจาก 52W high คิดที่ browser) */
export interface PeerBase {
  ticker: string;
  price: number | null;
  rs: number | null;
  stage: string | null;
  high52: number | null;
  pe: number | null;
  roe: number | null;
  revGrowth: number | null;
  npGrowth: number | null;
  sepa: boolean;
  kell: boolean;
  breakout: boolean;
  hasScanData: boolean;
}

export interface PeerGroup { peers: PeerBase[]; groupLabel: string; usedFallback: boolean }

/** กลุ่มย่อยเดียวกัน · น้อยกว่า 3 ตัว → ทั้ง sector */
export function peerTickers(sectors: readonly PeerSectorEntry[], sector: string, subsector: string | null): { tickers: string[]; usedFallback: boolean } {
  const tickers = [...new Set(sectors.filter(s => s.sector === sector && s.subsector === subsector).flatMap(s => s.tickers))];
  if (tickers.length >= 3) return { tickers, usedFallback: false };
  return { tickers: [...new Set(sectors.filter(s => s.sector === sector).flatMap(s => s.tickers))], usedFallback: true };
}

export function buildPeerGroup(
  data: { sectors: readonly PeerSectorEntry[]; combined: readonly PeerCombined[]; weinstein: readonly PeerWeinstein[] },
  sector: string | null,
  subsector: string | null,
): PeerGroup {
  if (!sector) return { peers: [], groupLabel: '', usedFallback: false };
  const { tickers, usedFallback } = peerTickers(data.sectors, sector, subsector);
  const combined = new Map(data.combined.map(r => [r.ticker, r]));
  const weinstein = new Map(data.weinstein.map(r => [r.Ticker, r]));
  const peers = tickers.map((t): PeerBase => {
    const c = combined.get(t);
    const w = weinstein.get(t);
    return {
      ticker: t,
      price: c?.price ?? null,
      rs: c?.rs_score ?? null,
      stage: shownStage(c),
      high52: w?.['52W_High'] ?? null,
      pe: w?.PE_Ratio ?? null,
      roe: w?.ROE != null ? w.ROE * 100 : null,
      revGrowth: c?.growth_yoy ?? null,
      npGrowth: c?.growth_qoq ?? null,
      sepa: c?.sepa ?? false,
      kell: c?.kell ?? false,
      breakout: c?.breakout ?? false,
      // Funds/REITs etc that sit in the sector map but never entered the
      // scan universe (e.g. BRRGIF, KBSPIF) - neither source file has an
      // entry at all, not just missing individual fields.
      hasScanData: c != null || w != null,
    };
  });
  return { peers, groupLabel: usedFallback ? sector : (subsector || sector), usedFallback };
}
