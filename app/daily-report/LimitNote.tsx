// ใต้ตารางแผน: เส้น −7% คืออะไร + ผลย้อนหลัง (lib/exitStudy)
import { EXIT_STUDY, LIMIT_LABEL, pctText } from '@/lib/exitStudy';

export default function LimitNote() {
  return (
    <details className="group rounded-xl border border-white/[0.07] bg-[#13161e] px-4" data-testid="plan-limit-note">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 py-2 text-[14px] text-white/75 [&::-webkit-details-marker]:hidden">
        <b className="font-semibold text-[#c4b5fd]">เส้น{LIMIT_LABEL}</b><span>คิดจากราคาที่ซื้อจริง · กันเสียหนัก ไม่ได้เพิ่มกำไร</span>
        <span aria-hidden="true" className="ml-auto text-white/45 group-open:hidden">▼</span><span aria-hidden="true" className="ml-auto hidden text-white/45 group-open:inline">▲</span>
      </summary>
      <div className="space-y-3 border-t border-white/[0.07] py-3 text-[14px] text-white/75">
        {EXIT_STUDY.map(s => (
          <div key={s.name} data-testid="plan-limit-study">
            <p><b className="text-white">{s.name}</b> <span className="text-white/55">{s.n} ครั้ง · {s.span}</span></p>
            <dl className="mt-1 grid max-w-[560px] grid-cols-[minmax(0,1fr)_auto_auto] gap-x-5 gap-y-0.5 tabular-nums">
              <dt className="text-[13px] text-white/45">ถือ 20 วัน</dt><dd className="text-right text-[13px] text-white/45">ไม่มีเส้น</dd><dd className="text-right text-[13px] text-white/45">มีเส้น −7%</dd>
              {([['กำไรเฉลี่ยต่อครั้ง', 'avgPct'], ['เฉลี่ย 10% ที่เสียหนักสุด', 'tail10Pct'], ['เสียมากสุด', 'worstPct']] as const).map(([t, k]) => (
                <div key={k} className="contents"><dt>{t}</dt><dd className="text-right">{pctText(s.none[k])}</dd><dd className="text-right font-semibold text-white">{pctText(s.limit[k])}</dd></div>
              ))}
            </dl>
          </div>
        ))}
        <p className="text-[13px] leading-relaxed text-white/55">วิธีวัด: ซื้อราคาเปิดวันถัดจากวันแรกที่ติดสแกน (ไม่ได้รอผ่านจุดเข้า) หักค่าธรรมเนียม 0.4% · ราคาเปิดต่ำกว่าเส้นได้ จึงเสียเกิน 7% ได้ · ยังไม่ผ่านเกณฑ์ทดสอบว่าเป็นกฎขายที่ดี · ศึกษาครั้งเดียว 1 ม.ค. 2570 ไม่อัปเดตรายวัน</p>
      </div>
    </details>
  );
}
