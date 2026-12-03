'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { KNOWLEDGE_TABS } from '@/lib/knowledge/patterns';
import { buildLukTab, buildRsTab } from '@/lib/knowledge/rsKbTabs';
import type { RsPattern } from '@/lib/knowledge/rsKb';
import { useKbData } from '@/components/KbDataProvider';
import KnowledgeRsCard from '@/components/KnowledgeRsCard';
import KnowledgeChart from '@/components/KnowledgeChart';
import KnowledgeRelationshipTable from '@/components/KnowledgeRelationshipTable';

// หน้า static (○): ส่วนที่อ่าน ?tab=&p= (ลิงก์จาก Report Card) อยู่ใน Suspense
export default function KnowledgePage() {
  return (
    <Suspense fallback={null}>
      <KnowledgeInner />
    </Suspense>
  );
}

function KnowledgeInner() {
  const kb = useKbData();
  // แท็บเดิม 7 อัน + RS Leaders (7) + Martin Luk (ต่อท้าย)
  const tabs = useMemo(() => [...KNOWLEDGE_TABS, buildRsTab(kb), buildLukTab(kb)], [kb]);
  const params = useSearchParams();
  const wantTab = params.get('tab');
  const wantP = params.get('p');
  const [tabId, setTabId] = useState(() => (tabs.some(t => t.id === wantTab) ? (wantTab as string) : tabs[0].id));
  const tab = tabs.find(t => t.id === tabId) ?? tabs[0];
  const [patternId, setPatternId] = useState(() => {
    const t = tabs.find(x => x.id === wantTab);
    return t?.patterns.find(x => x.id === wantP)?.id ?? (t ?? tabs[0]).patterns[0].id;
  });
  const pattern = tab.patterns.find(p => p.id === patternId) ?? tab.patterns[0];
  const rsPattern = 'rs' in pattern ? (pattern as RsPattern) : null;

  function selectTab(id: string) {
    setTabId(id);
    const newTab = tabs.find(t => t.id === id);
    if (newTab) setPatternId(newTab.patterns[0].id);
  }

  function jumpToStage(id: string) {
    setTabId('market-stage');
    setPatternId(id);
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-[18px] font-bold text-white">Knowledge Base</h1>
        <p className="text-[12px] text-white/35 mt-0.5">
          Pattern ตัวอย่างของแต่ละ scan — ข้อมูลจำลอง ไม่ใช่ราคาจริง
        </p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 md:overflow-visible md:flex-wrap">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => selectTab(t.id)}
            className={`px-4 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-all flex-shrink-0 ${
              tabId === t.id ? 'bg-white/10 text-white' : 'bg-white/[0.03] text-white/40 hover:text-white/70'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-[12px] text-white/30 leading-relaxed max-w-3xl">{tab.intro}</p>

      {/* Pattern pills */}
      <div className="flex flex-wrap gap-1.5">
        {tab.patterns.map(p => (
          <button
            key={p.id}
            onClick={() => setPatternId(p.id)}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium transition-all ${
              patternId === p.id ? 'bg-[#7F77DD] text-white' : 'bg-white/[0.04] text-white/40 hover:text-white/70'
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Chart (left) + criteria card (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 items-start">
        <KnowledgeChart
          shape={pattern.shape} markers={pattern.markers} zones={pattern.zones}
          {...(rsPattern ? { lines: rsPattern.rs.lines, legend: rsPattern.rs.legend, readable: true, showEma: false } : {})}
        />

        {rsPattern ? <KnowledgeRsCard pattern={rsPattern} /> : (
        <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-[14px] font-bold text-white mb-1.5">{pattern.name}</h2>
            <p className="text-[12.5px] text-white/50 leading-relaxed">{pattern.description}</p>
          </div>

          {pattern.phaseTable ? (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-[12px] min-w-[300px]">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-white/30">
                    <th className="text-left font-semibold px-2 py-2 w-[26%]">ระยะ</th>
                    <th className="text-left font-semibold px-2 py-2">พฤติกรรมราคา</th>
                    <th className="text-left font-semibold px-2 py-2">จิตวิทยา / จุดสังเกต</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {pattern.phaseTable.map((row, i) => (
                    <tr key={i}>
                      <td className="px-2 py-2.5 text-white/85 font-medium align-top">{row.phase}</td>
                      <td className="px-2 py-2.5 text-white/60 leading-relaxed align-top">{row.priceBehavior}</td>
                      <td className="px-2 py-2.5 text-white/60 leading-relaxed align-top">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/30 mb-2">
                  Scan มองหาอะไร
                </h3>
                <ul className="space-y-1.5">
                  {pattern.checklist.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-[12.5px] text-white/65 leading-relaxed">
                      <span className="text-[#1D9E75] flex-shrink-0 font-bold mt-0.5">✓</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#1D9E75] mb-2">
                  จุดเข้า
                </h3>
                <ul className="space-y-1.5">
                  {pattern.entry.map((e, i) => (
                    <li key={i} className="text-[12.5px] text-white/65 leading-relaxed">{e}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#E24B4A] mb-2">
                  จุดระวัง / Failure Case
                </h3>
                <ul className="space-y-1.5">
                  {pattern.failure.map((f, i) => (
                    <li key={i} className="text-[12.5px] text-white/65 leading-relaxed">{f}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
        )}
      </div>

      {tab.showRelationshipTable && <KnowledgeRelationshipTable onJumpToStage={jumpToStage} />}
    </div>
  );
}
