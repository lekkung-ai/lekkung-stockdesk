// server เท่านั้น (อ่านตอน build ของหน้า static) — ห้าม import จากไฟล์ 'use client'
import path from 'path';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { reportBarFrom, type ReportBarData } from '@/lib/reportCardBar';

export function loadReportBar(scanKey: string): ReportBarData | null {
  return reportBarFrom(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'report_card.json')), scanKey);
}
