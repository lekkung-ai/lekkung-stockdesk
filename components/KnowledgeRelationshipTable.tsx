'use client';

import {
  RELATIONSHIP_TABLE,
  RELATIONSHIP_SUMMARY,
  RELATIONSHIP_CLOSING,
  RELATIONSHIP_REFERENCES,
} from '@/lib/knowledge/patterns';

// Shown at the bottom of both the Dow Theory and Wyckoff tabs (one shared
// component instance) — maps the three frameworks' phases onto each other
// and links each row to the matching pattern in the Market Stage tab.
export default function KnowledgeRelationshipTable({
  onJumpToStage,
}: {
  onJumpToStage: (patternId: string) => void;
}) {
  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4 md:p-6 space-y-5">
      <div>
        <h2 className="text-[18px] font-bold text-white mb-1.5">ความสัมพันธ์ระหว่างสามศาสตร์</h2>
        <p className="text-[16px] text-white/75 leading-relaxed">
          Dow Theory, Wyckoff, และ Market Stage scan ของ StockDesk อธิบายวงจรราคาเดียวกันจากคนละมุม — ตารางนี้เชื่อมคำศัพท์ของแต่ละศาสตร์เข้าด้วยกัน
        </p>
      </div>

      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-[15px] md:text-[16px]">
          <thead>
            <tr className="text-[14px] text-white/60">
              <th className="text-left font-semibold px-2 py-2">Dow</th>
              <th className="text-left font-semibold px-2 py-2">Wyckoff</th>
              <th className="text-left font-semibold px-2 py-2">Market Stage (scan เรา)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {RELATIONSHIP_TABLE.map((row) => (
              <tr key={row.stagePatternId}>
                <td className="px-2 py-2.5 text-white/80">{row.dow}</td>
                <td className="px-2 py-2.5 text-white/80">{row.wyckoff}</td>
                <td className="px-2 py-2.5">
                  <button
                    onClick={() => onJumpToStage(row.stagePatternId)}
                    className="min-h-11 text-left text-[#a5a0f5] hover:text-white font-medium underline decoration-dotted underline-offset-2 transition-colors"
                  >
                    {row.stageLabel}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2.5">
        {RELATIONSHIP_SUMMARY.map((p, i) => (
          <p key={i} className="text-[16px] text-white/80 leading-relaxed">
            {p}
          </p>
        ))}
        <p className="text-[16px] text-white/85 leading-relaxed font-medium">{RELATIONSHIP_CLOSING}</p>
      </div>

      <div className="pt-3 border-t border-white/[0.06]">
        <h3 className="text-[15px] font-semibold text-white/70 mb-1.5">อ้างอิง</h3>
        <ul className="space-y-0.5">
          {RELATIONSHIP_REFERENCES.map((ref, i) => (
            <li key={i} className="text-[14px] text-white/60 leading-relaxed">
              {ref}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
