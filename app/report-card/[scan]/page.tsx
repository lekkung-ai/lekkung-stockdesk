import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import rawReportCard from '@/data/scans/report_card.json';
import ReportCardDetailClient from './ReportCardDetailClient';
import { loadReportCardLight } from '@/lib/reportCardLightData';
import { ReportCardLightB } from '@/components/reportCard/LightSection';
import ScanTopNotes from '@/components/reportCard/ScanTopNotes';
import LiquidBox from '@/components/reportCard/LiquidBox';
import { readSetupAdtv } from '@/lib/historySummary/setupAdtv';
import { BackLink } from '@/components/reportCard/EventsUi';
import { SCAN_ROUTE_MAP } from '@/components/reportCard/scanRoutes';
import { isCollecting, ReportCardFile, SCAN_COLORS, SCAN_DESC, SCAN_LABELS, SCAN_ORDER } from '@/lib/reportCard';

const data = rawReportCard as unknown as ReportCardFile;

export async function generateStaticParams() {
  return SCAN_ORDER.map(scan => ({ scan }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ scan: string }>;
}): Promise<Metadata> {
  const { scan } = await params;
  const name = SCAN_LABELS[scan] ?? scan;
  return { title: `${name} — Report Card` };
}

export default async function ScanDetailPage({
  params,
}: {
  params: Promise<{ scan: string }>;
}) {
  const { scan } = await params;
  if (!SCAN_LABELS[scan]) notFound();

  const scanData = data.scans?.[scan];
  // สแกนที่เพิ่งเพิ่ม ยังไม่มีในไฟล์จนกว่าสแกนรอบถัดไป
  if (!scanData) {
    return (
      <div className="p-4 md:p-6 space-y-4" data-testid="rc-wait">
        <BackLink scanHref={SCAN_ROUTE_MAP[scan]} scanLabel={SCAN_LABELS[scan]} />
        <h1 className="text-[22px] font-extrabold text-white">{SCAN_LABELS[scan]}</h1>
        <p className="rounded-xl border border-white/[0.07] bg-[#13161e] p-5 text-[15px] text-white/75">ยังไม่มีผลในไฟล์ Report Card · จะขึ้นหลังสแกนรอบถัดไป</p>
      </div>
    );
  }

  // แยกตามไฟสัญญาณตลาด (ขั้น 3) — ไม่มี by_light = null → หน้าเหมือนเดิม
  const light = loadReportCardLight(rawReportCard, scan);
  return (
    <ReportCardDetailClient
      topSlot={<><LiquidBox scan={scanData} adtv={readSetupAdtv()[scan]} /><ScanTopNotes scanKey={scan} scan={scanData} /></>}
      lightSlot={light && !isCollecting(scanData) ? <ReportCardLightB scanKey={scan} data={light.byLight} nPass={light.nPass} extras={light.extras} /> : null}
      scanKey={scan}
      scanLabel={SCAN_LABELS[scan]}
      scanColor={SCAN_COLORS[scan] ?? '#7F77DD'}
      scanDesc={SCAN_DESC[scan]}
      scanData={scanData}
      meta={{
        generated_at: data.generated_at,
        assumptions: data.assumptions ?? {},
        history_range: data.history_range,
        price_range: data.price_range,
        stage_confirmed_range: data.stage_confirmed_range ?? null,
      }}
    />
  );
}
