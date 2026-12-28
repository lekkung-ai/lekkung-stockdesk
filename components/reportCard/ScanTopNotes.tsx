// ส่วนบนสุดของ /report-card/<สแกน> ที่เพิ่ม 28 ธ.ค. 2026: ผลวันถัดไป (สแกนเล่นสั้น) · กำลังเก็บข้อมูล · ที่มาของ eFin / VCP
import Link from 'next/link';
import { collectingText, DAYTRADE_SCANS, fmtInt, fmtPct, fmtShortDate, isCollecting, isNum, NEUTRAL, returnColor, type NextDay, type ScanReport } from '@/lib/reportCard';
import { isSmallCell } from '@/lib/reportCardMeta';
import { READABLE, TS } from '@/lib/typeScale';
import { VCP_STUDY_TEXT } from '@/lib/vcpStudy';
import { allText, comparePeriods, sinceText } from '@/lib/reportCardPeriods';

const BOX = 'rounded-xl border border-white/[0.07] bg-[#13161e] p-5';
/** วันที่แก้สูตรฐาน VCP (F1') · รายชื่อก่อนวันนี้มาจากสูตรเดิม */
const VCP_FIX_DATE = '2026-12-10';

function NextDayCard({ x }: { x: NextDay }) {
  const cells: [string, string, string][] = [
    ['ผลเฉลี่ย (เปิด → ปิด)', fmtPct(x.avg_return_pct), returnColor(x.avg_return_pct)],
    ['ค่ากลาง', fmtPct(x.median_return_pct), returnColor(x.median_return_pct)],
    ['ครั้งที่กำไร', isNum(x.win_rate_pct) ? `${x.win_rate_pct.toFixed(0)}%` : '—', NEUTRAL],
    ['เปิด → สูงสุดของวัน (เฉลี่ย)', fmtPct(x.avg_high_pct), NEUTRAL],
  ];
  return (
    <section className={BOX} data-testid="rc-nextday">
      <h2 className={`${TS.sectionTitle} text-white`}>ผลวันถัดไป: ซื้อราคาเปิด ขายราคาปิดวันเดียวกัน
        {isSmallCell(x.n, x.n_days) && <span className={`ml-2 rounded border border-amber-400/50 px-1.5 ${TS.body} font-medium text-amber-300`}>ตัวอย่างน้อย</span>}
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        {cells.map(([label, value, color]) => (
          <div key={label}><div className="text-[22px] font-bold leading-tight tabular-nums" style={{ color }}>{value}</div><div className={`${TS.body} text-white/60`}>{label}</div></div>
        ))}
      </div>
      <p className={`${TS.body} mt-3 text-white/60 ${READABLE}`}>
        {fmtInt(x.n)} ครั้ง จาก {fmtInt(x.n_days)} วัน · นับเฉพาะวันแรกที่ติดสแกน{x.n_no_trade > 0 && ` · ตัด ${fmtInt(x.n_no_trade)} ครั้งที่วันถัดไปไม่มีซื้อขาย`} · ยังไม่หักค่าคอมมิชชัน
      </p>
    </section>
  );
}

export default function ScanTopNotes({ scanKey, scan }: { scanKey: string; scan: ScanReport }) {
  const daytrade = DAYTRADE_SCANS.includes(scanKey), nd = daytrade && (scan.next_day?.n ?? 0) > 0 ? scan.next_day! : null;
  const src = (id: string) => scan.sources?.find(s => s.src === id);
  const mine = scanKey === 'efin' ? src('efin') : undefined, tv = scanKey === 'efin' ? src('tv') : undefined;
  const from = scan.scan_range?.first_date;
  const periods = isCollecting(scan) ? null : comparePeriods(scan);
  return (
    <>
      {periods && (
        <div className={BOX} data-testid="rc-periods">
          <p className={`${TS.sectionTitle} text-white tabular-nums`}>{sinceText(periods)}</p>
          <p className={`${TS.tableCell} mt-1 text-white/70 tabular-nums`}>{allText(periods)}</p>
          <p className={`${TS.body} mt-2 text-white/55 ${READABLE}`}>สูตรอื่นเริ่มเก็บตั้งแต่ปลาย มิ.ย. เป็นต้นมา จึงเทียบกันด้วยบรรทัดบน · ตัวเลขส่วนอื่นของหน้านี้นับทั้งหมดตั้งแต่ {fmtShortDate(periods.allFrom)}</p>
        </div>
      )}
      {nd && <NextDayCard x={nd} />}
      {daytrade && <p className={`${TS.tableCell} text-white/75 ${READABLE}`} data-testid="rc-daytrade-note">สแกนนี้ใช้เล่นสั้น ผลวันถัดไปคือผลหลัก · ส่วนถือ 5–20 วันด้านล่างเป็นข้อมูลประกอบ</p>}
      {isCollecting(scan) && (
        <div className={BOX} data-testid="rc-collecting">
          <p className={`${TS.tableCell} font-semibold text-white`}>{collectingText(scan.scan_range)}</p>
          <p className={`${TS.body} mt-1 text-white/60`}>ยังไม่มีไม้ที่ปิด (ไม้ปิดเมื่อหลุดสแกนครบ 5 วันทำการ) จึงยังไม่สรุปผล</p>
        </div>
      )}
      {mine && (
        <p className={`${TS.body} text-white/70 ${READABLE}`} data-testid="rc-efin-source">
          รายชื่อถึง {fmtShortDate(mine.last_date)} มาจากไฟล์ eFin ของคุณ ({fmtInt(mine.n_days)} วัน){tv && ` · ตั้งแต่ ${fmtShortDate(tv.first_date)} มาจาก TradingView (${fmtInt(tv.n_days)} วัน)`} · วันที่ไม่มีรายชื่อในไฟล์ไม่นับเป็นวันสแกน
        </p>
      )}
      {scanKey === 'vcp' && (
        <div className={`${TS.body} space-y-1 text-white/70 ${READABLE}`} data-testid="rc-vcp-note">
          <p>วัดจากวันที่ติดรายชื่อ VCP ไม่ใช่วันที่ราคาทะลุ pivot{from && from < VCP_FIX_DATE && ` · รายชื่อก่อน ${fmtShortDate(VCP_FIX_DATE)} มาจากสูตรฐานเดิมก่อนแก้`}</p>
          <p>{VCP_STUDY_TEXT} · <Link href="/scanner?strategy=vcp" className="-my-3 inline-flex min-h-11 items-center text-[#7dd3fc] hover:underline">ดูวิธีวัดที่ปุ่ม VCP →</Link></p>
        </div>
      )}
    </>
  );
}
