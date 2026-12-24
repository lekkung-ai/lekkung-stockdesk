// ตัวเลขของแถบ "ผล D+10" (components/ReportCardBar) ของสแกนเดียว ตัดจาก report_card.json
// ไฟล์เต็ม ~2.8 MB → อ่านฝั่ง server เท่านั้น (lib/reportCardBarData.ts) แล้วส่งเฉพาะก้อนนี้เป็น prop

export interface ReportBarHorizon {
  n: number;
  avg_return_pct: number | null;
  win_rate_pct: number | null;
  n_win?: number;
  n_flat?: number;
  n_loss?: number;
}

export interface ReportBarData {
  /** horizons["10"] */
  d10: ReportBarHorizon;
  first_date?: string;
  last_date?: string;
}

interface ReportCardFile {
  scans?: Record<string, { horizons?: Record<string, ReportBarHorizon>; scan_range?: { first_date?: string; last_date?: string } } | undefined>;
}

/** ไม่มีไฟล์ / ไม่มีสแกนนี้ / ไม่มี D+10 → null (ไม่แสดงแถบ) */
export function reportBarFrom(raw: unknown, scanKey: string): ReportBarData | null {
  const scan = (raw as ReportCardFile | null)?.scans?.[scanKey];
  const h = scan?.horizons?.['10'];
  if (!h) return null;
  return {
    d10: { n: h.n, avg_return_pct: h.avg_return_pct, win_rate_pct: h.win_rate_pct, n_win: h.n_win, n_flat: h.n_flat, n_loss: h.n_loss },
    first_date: scan?.scan_range?.first_date,
    last_date: scan?.scan_range?.last_date,
  };
}
