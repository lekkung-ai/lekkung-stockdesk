// ตัวอ่านไฟล์ของแท็บ "อันดับ" ที่ /sector (server เท่านั้น) — path เขียนแบบ literal ทีละไฟล์ (ห้ามส่งชื่อไฟล์เป็นตัวแปร: Turbopack จะลากทั้งโฟลเดอร์ data/scans)
// ไฟล์ไหนไม่มี / อ่านไม่ได้ → null แล้ว build ยังผ่าน · ห้ามแตะ data/history/
import fs from 'fs';
import path from 'path';
import { stockSectorEntries } from '@/lib/sectorData';
import { medianPBV, medianPE } from '@/lib/valuation';
import { buildSectorRank, type RankStageInput, type SectorRankData } from '@/lib/sectorRank';
import { readOverview } from '@/lib/overviewData';
import { shownStage, type StageConfirmFields } from '@/lib/stageConfirm';

function readJson(full: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

export interface SectorRankPayload {
  rank: SectorRankData;
  generatedAt: string | null;
  /** นิยามผู้นำของการ์ด Overview เป็นข้อความ (ใช้ใน tooltip หัวคอลัมน์ ผู้นำ) · ไม่มีไฟล์ = null */
  leaderCriteria: string | null;
}

export function loadSectorRank(): SectorRankPayload {
  const cwd = process.cwd();
  const history = readJson(path.join(cwd, 'data', 'scans', 'sector_rs_history.json'));
  const stages = readJson(path.join(cwd, 'data', 'scans', 'market_stage.json'));
  const overview = readJson(path.join(cwd, 'data', 'scans', 'overview.json'));
  const rank = buildSectorRank({
    history,
    sectorRs: readJson(path.join(cwd, 'data', 'scans', 'sector_rs.json')),
    overview,
    rsRanking: readJson(path.join(cwd, 'data', 'scans', 'rs_ranking.json')),
    // Stage ยืนยัน (แบบ D) แทนค่าดิบในอันดับ / สัดส่วน Stage ของกลุ่ม · ไม่มีฟิลด์ = ค่าดิบ
    stages: Array.isArray(stages) ? (stages as (RankStageInput & StageConfirmFields)[]).map(s => ({ ...s, Stage: shownStage(s) ?? s.Stage })) : [],
    sectors: stockSectorEntries,
    pe: medianPE,
    pbv: medianPBV,
  });
  const g = history && typeof history === 'object' ? (history as { generated_at?: unknown }).generated_at : null;
  return { rank, generatedAt: typeof g === 'string' ? g : null, leaderCriteria: readOverview(overview).leaders?.criteriaText ?? null };
}
