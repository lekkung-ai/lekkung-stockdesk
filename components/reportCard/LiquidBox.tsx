// บนสุดของ /report-card/<สแกน>: ผลแยกหุ้นที่หน้าสแกนแสดง (≥ 5 ลบ./วัน) กับหุ้นซื้อขายน้อย (lib/reportCardLiquid)
import { fmtInt, fmtPct, isCollecting, isNum, returnColor, type ScanReport } from '@/lib/reportCard';
import { COST_NOTE, LIQUID_LABEL, liquidStats, type SetupAdtv } from '@/lib/reportCardLiquid';
import { RC_SMALL_N } from '@/lib/reportCardMeta';
import { READABLE, TS } from '@/lib/typeScale';

export default function LiquidBox({ scan, adtv }: { scan: ScanReport; adtv: SetupAdtv | undefined }) {
  const x = isCollecting(scan) ? null : liquidStats(scan.setups, adtv);
  if (!x) return null;
  const rows = [
    { name: `หุ้นซื้อขาย ${LIQUID_LABEL}`, s: x.liquid, se: x.liquid.se, main: true },
    { name: 'หุ้นซื้อขายน้อยกว่านั้น', s: x.thin, se: null, main: false },
    { name: 'รวมทุกหุ้น', s: x.all, se: null, main: false },
  ];
  return (
    <section className="rounded-xl border border-white/[0.07] bg-[#13161e] p-5" data-testid="rc-liquid">
      <h2 className={`${TS.sectionTitle} text-white`}>แยกตามสภาพคล่อง</h2>
      <table className="mt-2 w-full max-w-[640px] text-left tabular-nums">
        <thead><tr className={`${TS.body} text-white/45`}><th className="py-1.5 pr-2 font-medium">ไม้ที่ปิดแล้ว</th><th className="py-1.5 text-right font-medium">ไม้</th><th className="py-1.5 pl-3 text-right font-medium">ผลเฉลี่ย</th><th className="py-1.5 pl-3 text-right font-medium">กำไร</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.name} className={`border-t border-white/[0.06] ${TS.tableCell} ${r.main ? 'font-semibold text-white' : 'text-white/70'}`}>
              <td className="py-2 pr-2">{r.name}</td>
              <td className="py-2 text-right">{fmtInt(r.s.n)}</td>
              <td className="py-2 pl-3 text-right" style={{ color: returnColor(r.s.avg) }}>{fmtPct(r.s.avg)}{r.se != null && r.s.n >= RC_SMALL_N && <span className={`block ${TS.body} font-normal text-white/50`}>±{r.se.toFixed(1)}</span>}</td>
              <td className="py-2 pl-3 text-right">{isNum(r.s.winPct) ? `${r.s.winPct.toFixed(0)}%` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={`${TS.body} mt-2 text-white/60 ${READABLE}`}>
        วัดสภาพคล่องวันแรกที่ติดสแกน{x.unknown > 0 && ` · ไม่มีข้อมูล ${fmtInt(x.unknown)} ไม้`} · <span className="text-[#EF9F27]">{COST_NOTE}</span> · ตัวเลขส่วนอื่นของหน้านี้นับทุกหุ้น
      </p>
    </section>
  );
}
