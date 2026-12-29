'use client';

// การ์ดขวาของแท็บ RS Leaders (7) / Martin Luk: คืออะไร · SCAN มองหาอะไร · จุดเข้า · จุดระวัง · ผลย้อนหลังจริง · ที่มา
// ผลย้อนหลังจริง (rs.rc) เป็น null = ไม่แสดงบรรทัดนี้ (ไม่มีไฟล์ / ไม่มีกลุ่มนั้น)
import Link from 'next/link';
import type { RsPattern } from '@/lib/knowledge/rsKb';

const H = 'text-[17px] font-bold mb-2';

export default function KnowledgeRsCard({ pattern }: { pattern: RsPattern }) {
  const { rs } = pattern;
  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl min-w-0 p-4 md:p-6 space-y-6" data-testid="kb-rs-card">
      <div>
        <h2 className="text-[18px] font-bold text-white mb-2">
          {pattern.name}
          {rs.tag && <span className="ml-2 align-middle rounded-md bg-white/[0.07] px-2 py-0.5 text-[14px] font-bold text-white/70">{rs.tag}</span>}
        </h2>
        <p className="text-[16px] text-white/70 leading-[1.75]">{pattern.description}</p>
      </div>

      {pattern.checklist.length > 0 && (
        <div>
          <h3 className={`${H} text-white/65`}>SCAN มองหาอะไร</h3>
          <ul className="space-y-1.5">
            {pattern.checklist.map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-[16px] text-white/70 leading-[1.75]">
                <span className="text-[#00a888] flex-shrink-0 font-bold mt-0.5">✓</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pattern.entry.length > 0 && (
        <div>
          <h3 className={`${H} text-[#00a888]`}>จุดเข้า</h3>
          <ul className="space-y-1.5">
            {pattern.entry.map((e, i) => <li key={i} className="text-[16px] text-white/70 leading-[1.75]">{e}</li>)}
          </ul>
        </div>
      )}

      {rs.warn.length > 0 && (
        <div>
          <h3 className={`${H} text-[#e76624]`}>จุดระวัง</h3>
          <ul className="space-y-1.5">
            {rs.warn.map((w, i) => <li key={i} className="text-[16px] text-white/70 leading-[1.75]">{w}</li>)}
          </ul>
        </div>
      )}

      {rs.phaseTable && (
        <div data-testid="kb-phase-table">
          <h3 className={`${H} text-white/65`}>{rs.phaseTable.title}</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-[16px]">
              <thead>
                <tr>{rs.phaseTable.head.map(h => <th key={h} className="px-2 py-1.5 text-left text-[14px] font-semibold text-white/60 border-b border-white/[0.1]">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rs.phaseTable.rows.map(r => (
                  <tr key={r[0]} data-row={r[0]}>
                    {r.map((c, i) => <td key={i} className={`px-2 py-2 align-top border-b border-white/[0.06] ${i === 0 ? 'font-semibold text-white whitespace-nowrap' : 'text-white/75'}`}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[14px] text-white/60 leading-[1.75]" data-testid="kb-phase-table-note">{rs.phaseTable.note}</p>
        </div>
      )}

      {rs.table && (
        <div data-testid="kb-table">
          <h3 className={`${H} text-white/65`}>{rs.table.title}</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-[16px]">
              <thead>
                <tr>{rs.table.head.map(h => <th key={h} className="px-2 py-1.5 text-left text-[14px] font-semibold text-white/60 border-b border-white/[0.1]">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rs.table.rows.map(r => (
                  <tr key={r[0]} data-row={r[0]}>
                    {r.map((c, i) => <td key={i} className={`px-2 py-2 align-top border-b border-white/[0.06] ${i === 0 ? 'font-semibold text-white whitespace-nowrap' : 'text-white/75'}`}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rs.rc && (
        <div>
          <h3 className={`${H} text-white/65`}>ผลย้อนหลังจริง (Report Card)</h3>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[16px] text-white/75" data-testid="kb-rc">
            {rs.rc} ·{' '}
            <Link href={rs.rcHref} className="inline-flex min-h-11 items-center text-[#7dd3fc] hover:underline">ดูรายหุ้น →</Link>
          </div>
        </div>
      )}

      <p className="text-[14px] text-white/65 leading-[1.75]" data-testid="kb-source">ที่มา: {rs.source}</p>
    </div>
  );
}
