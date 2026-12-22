import Link from 'next/link';
import type { OvLight } from '@/lib/overviewData';

// แถบสภาวะตลาดแบบกะทัดรัด — ใช้ร่วมกันที่ /scanner และหน้ากลยุทธ์ (/sepa /kell /breakout /rs-leaders)
// ข้อมูลแหล่งเดียว = overview.json (ไฟสัญญาณ Overview) · ไม่มีคำแนะนำเพิ่ม · light = null → ไม่แสดงแถบ
const LIGHT_CLS: Record<string, string> = { red: 'bg-[#e5484d]', yellow: 'bg-[#e9b93a]', green: 'bg-[#00a888]' };
const LIGHT_BORDER: Record<string, string> = { red: 'border-l-[#e5484d]', yellow: 'border-l-[#e9b93a]', green: 'border-l-[#00a888]' };

export default function MarketLightBar({ light: L, asOf, note, compact = false }: { light: OvLight | null; asOf: string | null; note?: string; compact?: boolean }) {
  if (!L) return null;
  // แบบย่อ (หัวหน้า /scanner): ปุ่มสูง 44px กดแล้วกางรายละเอียดลอยอยู่ข้างใต้ ไม่ดันรายชื่อลง
  if (compact) {
    return (
      <details className="group relative" data-testid="qs-market">
        <summary className={`flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2.5 rounded-lg border border-l-4 border-white/[0.12] bg-[#13161e] px-3 py-1 text-label [&::-webkit-details-marker]:hidden ${LIGHT_BORDER[L.color] ?? ''}`}>
          <span className={`inline-block h-3 w-3 shrink-0 rounded-full ${LIGHT_CLS[L.color] ?? 'bg-white/30'}`} />
          <span className="font-semibold text-white">ตลาด{L.nPass != null && ` ผ่าน ${L.nPass}/${L.checks.length}`}</span>
          {L.sizeLabel && <span className="text-white/75">ใช้เงิน <b className="text-white">{L.sizeLabel}</b></span>}
          {L.nPass === 0 && <span className="font-semibold text-[#5eead4]">สัญญาณเขียว = ไม้ทดลอง</span>}
          <span className="text-[#6fb1f5] group-open:hidden">ดูเหตุผล</span><span className="hidden text-[#6fb1f5] group-open:inline">ซ่อน</span>
        </summary>
        <div className="absolute left-0 top-full z-20 mt-1 w-[min(520px,calc(100vw-32px))] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#1a1e28] p-4 text-body shadow-2xl">
          {L.sentence && <p className="text-ink">{L.sentence}</p>}
          <ul>
            {L.checks.map(c => c.hint && <li key={c.key} className="text-white/75"><span className={c.pass ? 'text-emerald-400' : 'text-rose-400'}>{c.pass ? '✓' : '✕'}</span> {c.hint}</li>)}
          </ul>
          <p className="text-label text-meta">{asOf ? `ข้อมูล ${asOf} · ` : ''}{note ?? 'สภาวะตลาดไม่ตัดหุ้นออกจากลิสต์'} · <Link href="/" className="text-[#6fb1f5] hover:underline" data-testid="qs-market-link">ดูที่ Overview</Link></p>
        </div>
      </details>
    );
  }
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
