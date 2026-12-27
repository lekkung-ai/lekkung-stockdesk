import path from 'path';
import { avgAdtvMap } from '@/lib/lekkungColumns';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { loadReportBar } from '@/lib/reportCardBarData';
import { lekkungData } from '@/lib/strategyData/lekkung';
import LekkungClient from './LekkungClient';

// server component บาง ๆ (static): ตัดตัวเลข Report Card ของสแกนนี้ + ADTV เฉลี่ยของหุ้นในสแกนตอน build · ตัวหน้าอยู่ใน LekkungClient
export default function LekkungPage() {
  const avgAdtv = avgAdtvMap(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage.json')), lekkungData.map(s => s.Ticker));
  return <LekkungClient reportBar={loadReportBar('lekkung_growth')} avgAdtv={avgAdtv} />;
}
