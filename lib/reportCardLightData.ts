// ตัวโหลดของ /report-card และ /report-card/[scan] (server เท่านั้น · อ่านตอน build ของหน้า static ○)
// อ่านด้วย path literal ทีละไฟล์ (เหมือน lib/quantScannerFiles.ts) · ไฟล์ไหนไม่มี → null แล้ว build ยังผ่าน (หน้าซ่อนส่วนใหม่)
// ห้ามแตะ data/history/ · market_regime_history.json อ่านเฉพาะตอน build เพื่อหา "ช่วงวันที่ติดธง / จำนวนรอบขาขึ้น"
import path from 'path';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { readOverview } from '@/lib/overviewData';
import { readByLight, readRegimeExtras, type ByLight, type RegimeExtras } from '@/lib/reportCardLight';

export interface ReportCardLightData {
  byLight: ByLight;
  /** ไฟวันนี้ = overview.json light.n_pass (null = ไม่มีไฟล์) */
  nPass: number | null;
  overviewAsOf: string | null;
  extras: RegimeExtras | null;
}

/** rc = report_card.json ทั้งไฟล์ที่หน้า import อยู่แล้ว · ไม่มี by_light → null (หน้าเหมือนเดิม) */
export function loadReportCardLight(rc: unknown, scan?: string): ReportCardLightData | null {
  const all = readByLight(rc);
  if (!all) return null;
  const byLight = { ...all, days: (scan && all.scanDays?.[scan]) || all.days }; // หน้าของสแกน = ช่วงวันที่ของสแกนนั้น
  const cwd = process.cwd();
  const ov = readOverview(readJsonFile(path.join(cwd, 'data', 'scans', 'overview.json')));
  const regime = readJsonFile(path.join(cwd, 'data', 'scans', 'market_regime_history.json'));
  return {
    byLight,
    nPass: ov.light?.nPass ?? null,
    overviewAsOf: ov.asOf,
    extras: readRegimeExtras(regime, byLight.days?.first ?? null, byLight.days?.last ?? null),
  };
}
