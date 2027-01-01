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
import { WAIT_LABEL } from '@/lib/scanNotes';
import { READY_MAX_TO_PIVOT } from '@/lib/sepaTier';
import { BREAKOUT_BOX_WIDTH_MAX_DEFAULT } from '@/lib/breakoutRules';
import { tableHref } from '@/lib/formulaTable';
import { NEAR_BOX_MAX_PCT, styleOf, type PlanStyle } from '@/lib/tomorrowPlan';
import { loadPlan } from '@/lib/tomorrowPlanData';
import { TS } from '@/lib/typeScale';
import LimitNote from './LimitNote';
import PlanTable from './PlanTable';

const LIGHT: Record<string, { name: string; dot: string }> = {
  red: { name: 'แดง', dot: 'bg-[#e5484d]' }, yellow: { name: 'เหลือง', dot: 'bg-[#e9b93a]' }, green: { name: 'เขียว', dot: 'bg-[#00a888]' },
};
const CARD = 'rounded-xl border border-white/[0.07] bg-[#13161e]';
const H2 = 'text-[16px] font-bold text-white';

const SECTIONS: { key: PlanStyle; title: string; about: string[] }[] = [
  { key: 'breakout', title: 'เบรกกรอบสะสม', about: [`Breakout: พักในกรอบกว้างไม่เกิน ${BREAKOUT_BOX_WIDTH_MAX_DEFAULT}% ห่างขอบบนไม่เกิน ${NEAR_BOX_MAX_PCT}%`] },
  { key: 'hold', title: 'ถือตามเทรนด์', about: [`SEPA: ฐาน VCP แกว่งแคบลง ห่าง pivot ไม่เกิน ${READY_MAX_TO_PIVOT}%`, `Lekkung Growth: ห่าง High รอบปีไม่เกิน ${WATCH_NEAR_HIGH_PCT}% · ยังไม่มีจุดออก`] },
];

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
        <p className="text-[14px] text-white/80">
          ใกล้จุดเข้า <b className="tabular-nums text-white" data-testid="plan-count">{plan.rows.length}</b> ตัว{plan.waiting.length > 0 && <> · {WAIT_LABEL} <b className="tabular-nums text-white">{plan.waiting.length}</b> ตัว</>}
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

      {SECTIONS.map(x => {
        const rows = plan.rows.filter(r => styleOf(r) === x.key), waiting = plan.waiting.filter(r => styleOf(r) === x.key);
        return (
          <section key={x.key} className={CARD} data-testid={`plan-${x.key}`}>
            <div className="border-b border-white/[0.07] px-4 py-3 md:px-3">
              <h2 className={H2}>{x.title} <span className="tabular-nums">{rows.length}</span> ตัว</h2>
              {x.about.map(t => <p key={t} className="mt-0.5 text-[14px] text-white/60">{t}</p>)}
            </div>
            <PlanTable rows={rows} waiting={waiting} />
          </section>
        );
      })}

      <LimitNote />

      <div className="space-y-1 text-[13px] leading-relaxed text-white/50" data-testid="plan-rules">
        <p>ทุกตัวซื้อขายเฉลี่ยตั้งแต่ {DEFAULT_MIN_ADTV_MB} ลบ./วัน · ไม่รวมกองทุน/REIT · เรียงจากใกล้จุดเข้าที่สุด ไม่ใช่เรียงตามความน่าสนใจ</p>
        <p>หุ้นที่มีจุดเข้าหลายสูตรแสดงครั้งเดียว ใช้ราคาจาก SEPA ก่อน แล้ว Breakout แล้ว Growth</p>
        <p>เล่นสั้นดูที่ <Link href={tableHref('lekkung_daytrade')} className="text-[#6fb1f5] hover:underline">Lekkung Daytrade</Link> มีจุดเข้า จุดออก และวอลุ่มที่ควรได้ถึง 10:30</p>
      </div>

      <section className={`${CARD} px-4 py-3`}>
        <h2 className={`${H2} mb-1`}>วันนี้เปลี่ยนอะไร</h2>
        <ScanChanges changes={plan.changes} />
      </section>

      {plan.warnings.length > 0 && <p className="text-[13px] text-white/50" data-testid="plan-warnings">บางส่วนของรอบนี้คำนวณไม่ได้: {plan.warnings.join(' · ')}</p>}
    </div>
  );
}
