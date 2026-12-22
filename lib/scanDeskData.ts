// ตัวโหลดของ /scan-desk (server เท่านั้น — อ่านตอน build ของหน้า static ○)
// path เขียนแบบ literal ทีละไฟล์ (เหตุผลใน lib/quantScannerFiles.ts) · ห้ามแตะ data/history/
import path from 'path';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { buildDesk, type DeskData } from '@/lib/scanDesk';

export function loadScanDesk(): DeskData | null {
  const cwd = process.cwd();
  return buildDesk({
    tv: readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans.json')),
    history: readJsonFile(path.join(cwd, 'data', 'scans', 'tv_scans_history.json')),
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade.json')),
    lekkungDiff: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung_daytrade_diff.json')),
    combined: readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json')),
    marketStage: readJsonFile(path.join(cwd, 'data', 'scans', 'market_stage.json')),
  });
}
