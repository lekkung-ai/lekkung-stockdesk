import Link from 'next/link';
import rawReportCard from '@/data/scans/report_card.json';
import { winFlatLoss } from '@/lib/winFlatLoss';
import { fmtRcRange, isSmallN } from '@/lib/reportCardMeta';

interface HorizonMetric {
  n: number;
  avg_return_pct: number | null;
  win_rate_pct: number | null;
  n_win?: number;
  n_flat?: number;
  n_loss?: number;
}

interface ReportCardFile {
  scans: Record<string, { horizons: Record<string, HorizonMetric>; scan_range?: { first_date?: string; last_date?: string } }>;
}

const reportCard = rawReportCard as unknown as ReportCardFile;

const DETAIL_PAGE_KEYS = ['sepa', 'kell', 'breakout', 'lekkung_growth', 'ppbp', 'oneil'];

// Per-scan performance summary, pulled from the same report_card.json that
// drives /report-card - "10 วันที่ผ่านมา" uses the D+10 forward-return
// horizon (win rate + avg return of picks made ~10 trading days ago).
// Returns null quietly if this scan isn't tracked in report_card.json yet
// (oneil, market-stage, stage-analysis aren't as of this writing) rather
// than showing a broken/empty bar.
export default function ReportCardBar({ scanKey }: { scanKey: string }) {
  const scan = reportCard.scans[scanKey];
  const horizon10 = scan?.horizons?.['10'];
  if (!horizon10 || horizon10.n === 0 || horizon10.win_rate_pct == null || horizon10.avg_return_pct == null) {
    return null;
  }

  const avg = horizon10.avg_return_pct;
  const wfl = winFlatLoss(horizon10);
  // ช่วงที่วัด = scan_range ของสแกนนั้นใน report_card.json (วันแรก–วันสุดท้ายที่ติดสแกน) · n = ไม้ที่วัดครบ D+10
  const range = fmtRcRange(scan?.scan_range?.first_date, scan?.scan_range?.last_date);
  const small = isSmallN(horizon10.n);
  const href = DETAIL_PAGE_KEYS.includes(scanKey) ? `/report-card/${scanKey}` : '/report-card';

  return (
    <Link
      href={href}
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-label text-white/40 hover:text-white/70 transition-colors"
      title="วัดผล 10 วันทำการหลังวันที่ติดสแกน · นับจากวันแรกที่ติดสแกน (ติดต่อเนื่องนับครั้งเดียว)"
      data-testid="rc-bar"
    >
      <span>ผล D+10 (10 วันทำการหลังติดสแกน):</span>
      {wfl ? (
        <span className="text-white/60 tabular-nums">
          ชนะ {wfl.win.toFixed(0)}% <span className="text-white/20">·</span> เสมอ {wfl.flat.toFixed(0)}%
        </span>
      ) : (
        <span className="text-white/60">win rate {horizon10.win_rate_pct.toFixed(0)}%</span>
      )}
      <span className="text-white/20">·</span>
      <span className={avg >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}>
        avg {avg >= 0 ? '+' : ''}{avg.toFixed(1)}%
      </span>
      <span className="text-white/20">·</span>
      <span className="tabular-nums" data-testid="rc-bar-meta">
        {range ? `${range} · ` : ''}n={horizon10.n.toLocaleString('en-US')}
      </span>
      {small && (
        <span className="rounded border border-[#EF9F27]/40 bg-[#EF9F27]/10 px-1.5 text-[12px] text-[#EF9F27]" data-testid="rc-bar-small">
          ตัวอย่างน้อย
        </span>
      )}
      <span className="text-white/25 underline decoration-dotted underline-offset-2">ดูรายละเอียด</span>
    </Link>
  );
}