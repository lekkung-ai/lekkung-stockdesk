import Link from 'next/link';
import type { OvLight } from '@/lib/overviewData';

// แถบสภาวะตลาดแบบกะทัดรัด — ใช้ร่วมกันที่ /scanner และหน้ากลยุทธ์ (/sepa /kell /breakout /rs-leaders)
// ข้อมูลแหล่งเดียว = overview.json (ไฟสัญญาณ Overview) · ไม่มีคำแนะนำเพิ่ม · light = null → ไม่แสดงแถบ
const LIGHT_CLS: Record<string, string> = { red: 'bg-[#e5484d]', yellow: 'bg-[#e9b93a]', green: 'bg-[#00a888]' };
const LIGHT_BORDER: Record<string, string> = { red: 'border-l-[#e5484d]', yellow: 'border-l-[#e9b93a]', green: 'border-l-[#00a888]' };

export default function MarketLightBar({ light: L, asOf, note }: { light: OvLight | null; asOf: string | null; note?: string }) {
  if (!L) return null;
  return (
    <div className={`rounded-xl border border-white/[0.07] border-l-4 bg-[#13161e] px-4 py-3 ${LIGHT_BORDER[L.color] ?? ''}`} data-testid="qs-market">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className={`inline-block h-3 w-3 shrink-0 rounded-full ${LIGHT_CLS[L.color] ?? 'bg-white/30'}`} />
        <span className="font-semibold text-white">สภาพตลาด</span>
        {L.sizeLabel && <span className="text-white/70">ใช้เงิน <b className="tabular-nums text-white">{L.sizeLabel}</b></span>}
        {L.nPass != null && <span className="text-white/70">ผ่าน <b className="tabular-nums text-white">{L.nPass}/{L.checks.length}</b></span>}
        {L.sentence && <span className="text-white/55">{L.sentence}</span>}
        <Link href="/" className="ml-auto text-[#338ced] hover:underline" data-testid="qs-market-link">ดูที่ Overview →</Link>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {L.checks.map(c => c.hint && (
          <span key={c.key} className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2 text-[12px] text-white/55">
            <span className={c.pass ? 'text-[#00a888]' : 'text-[#e5484d]'}>{c.pass ? '✓' : '✕'}</span> {c.hint}
          </span>
        ))}
      </div>
      <div className="mt-1 text-[12px] text-white/35">overview.json{asOf ? ` · ${asOf}` : ''} · {note ?? 'สภาวะตลาดไม่ตัดหุ้นออกจากลิสต์'}</div>
    </div>
  );
}
