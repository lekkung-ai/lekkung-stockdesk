// /daily-report "แผนพรุ่งนี้" — หน้า static (○): อ่านไฟล์ตอน build แล้วส่งให้ client เฉพาะแถวที่แสดง
import path from 'path';
import Link from 'next/link';
import rawGeneratedAt from '@/data/scans/generated_at.json';
import ScanChanges from '@/components/plan/ScanChanges';
import { latestScanDate, longDate, shortDate } from '@/lib/dailyReport';
import { WATCH_NEAR_HIGH_PCT } from '@/lib/dailyReportTabs';
import { DEFAULT_MIN_ADTV_MB } from '@/lib/liquidity';
import { readOverview } from '@/lib/overviewData';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { READY_MAX_TO_PIVOT } from '@/lib/sepaTier';
import { loadPlan } from '@/lib/tomorrowPlanData';
import { TS } from '@/lib/typeScale';
import PlanTable from './PlanTable';

const LIGHT: Record<string, { name: string; dot: string }> = {
  red: { name: 'แดง', dot: 'bg-[#e5484d]' }, yellow: { name: 'เหลือง', dot: 'bg-[#e9b93a]' }, green: { name: 'เขียว', dot: 'bg-[#00a888]' },
};
const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
const H2 = 'text-[16px] font-bold text-white';

export default function TomorrowPlanPage() {
  const plan = loadPlan();
  const ov = readOverview(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'overview.json')));
  const L = ov.light;
  const latest = latestScanDate(rawGeneratedAt as Record<string, unknown>);
  const isOld = plan.date != null && latest != null && plan.date !== latest;
  return (
    <div className="space-y-5 p-4 md:p-6" data-testid="tomorrow-plan">
      <header className="space-y-2">
        <h1 className={`${TS.pageTitle} text-white`}>แผนพรุ่งนี้</h1>
        <p className="text-[14px] text-white/60" data-testid="plan-dates">
          {plan.date ? <>สำหรับ {longDate(plan.nextDay)} · จากสแกน {shortDate(plan.date)}</> : 'ยังไม่มีข้อมูลสแกน'}
        </p>
        <p className="text-[14px] text-white/80" data-testid="plan-light">
          {L ? (
            <><span className={`mr-2 inline-block h-3 w-3 rounded-full align-[-1px] ${LIGHT[L.color].dot}`} />ตลาด{LIGHT[L.color].name}{L.nPass != null && ` ${L.nPass}/${L.checks.length}`}{L.sizeLabel && <> · ใช้เงิน <b className="text-white">{L.sizeLabel}</b></>}
              {ov.asOf && ov.asOf !== plan.date && <span className="text-white/50"> · ข้อมูล {shortDate(ov.asOf)}</span>}</>
          ) : 'ยังไม่มีข้อมูลไฟตลาด'}
        </p>
        <p className="text-[14px] text-white/60">
          รายการเฝ้า ไม่ใช่สัญญาณซื้อ · ดูผลย้อนหลังที่ <Link href="/report-card" className="text-[#6fb1f5] hover:underline">Report Card</Link>
        </p>
        {isOld && (
          <p className="rounded-lg border border-[#EF9F27]/25 bg-[#EF9F27]/10 px-3 py-2 text-[14px] text-[#EF9F27]" data-testid="plan-stale">
            แผนนี้มาจากสแกน {longDate(plan.date)} · สแกนล่าสุดคือ {longDate(latest)}
          </p>
        )}
      </header>

      <section className={CARD}>
        <h2 className={`${H2} border-b border-white/[0.07] px-4 py-3 md:px-3`}>ใกล้จุดเข้า <span className="tabular-nums" data-testid="plan-count">{plan.rows.length}</span> ตัว</h2>
        <PlanTable rows={plan.rows} />
        <div className="space-y-1 border-t border-white/[0.07] px-4 py-3 text-[13px] leading-relaxed text-white/50 md:px-3" data-testid="plan-rules">
          <p>SEPA: ฐาน VCP แกว่งแคบลง ห่าง pivot ไม่เกิน {READY_MAX_TO_PIVOT}% · Daytrade: วอลุ่มมาจริงและมีจุดที่ต้องผ่าน · Growth: ห่าง High รอบปีไม่เกิน {WATCH_NEAR_HIGH_PCT}%</p>
          <p>ซื้อขายเฉลี่ยตั้งแต่ {DEFAULT_MIN_ADTV_MB} ลบ./วัน · ไม่รวมกองทุน/REIT · ติดหลายสูตรใช้ราคาจาก SEPA ก่อน แล้ว Daytrade แล้ว Growth</p>
          <p>อีก = ระยะจากราคาปิดถึงจุดที่ต้องผ่าน · ออกเมื่อหลุด “—” = สูตรนั้นยังไม่มีจุดออก</p>
        </div>
      </section>

      <section className={`${CARD} px-4 py-3`}>
        <h2 className={`${H2} mb-1`}>วันนี้เปลี่ยนอะไร</h2>
        <ScanChanges changes={plan.changes} />
      </section>

      {plan.warnings.length > 0 && <p className="text-[13px] text-white/50" data-testid="plan-warnings">บางส่วนของรอบนี้คำนวณไม่ได้: {plan.warnings.join(' · ')}</p>}
    </div>
  );
}
