'use client';

import { Suspense, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { KNOWLEDGE_TABS, type KnowledgeTab } from '@/lib/knowledge/patterns';
import { buildLukTab, buildRsTab } from '@/lib/knowledge/rsKbTabs';
import type { RsPattern } from '@/lib/knowledge/rsKb';
import { useKbData } from '@/components/KbDataProvider';
import FullWidthPage from '@/components/FullWidthPage';
import KnowledgeRsCard from '@/components/KnowledgeRsCard';
import KnowledgePatternCard from '@/components/KnowledgePatternCard';
import KnowledgeChart from '@/components/KnowledgeChart';
import KnowledgeRelationshipTable from '@/components/KnowledgeRelationshipTable';

/** แท็บ RS Leaders / Martin Luk มาจาก rsKbTabs (ที่มาอยู่ในการ์ดแล้ว) → ใส่แค่ลิงก์หน้าสแกน */
const RS_LINKS: Record<string, KnowledgeTab['scanLink']> = {
  rs7: { href: '/rs-leaders', label: 'เปิดหน้า RS Leaders' },
  luk: { href: '/luk', label: 'เปิดหน้า Martin Luk' },
};

// หน้า static (○): ส่วนที่อ่าน ?tab=&p= อยู่ใน Suspense
export default function KnowledgePage() {
  return (
    <FullWidthPage className="space-y-4">
      <header>
        <h1 className="text-[23px] font-extrabold tracking-tight text-white">Knowledge Base</h1>
        <p className="mt-0.5 text-[15px] text-white/65">รูปแบบหุ้นตามต้นตำรับ เทียบกับสิ่งที่สแกนของเราเช็คจริง</p>
      </header>
      <Suspense fallback={null}>
        <KnowledgeInner />
      </Suspense>
    </FullWidthPage>
  );
}

const go = (tab: string, p: string) => window.history.replaceState(null, '', `?tab=${tab}&p=${p}`);

function KnowledgeInner() {
  const kb = useKbData();
  const tabs = useMemo(() => [...KNOWLEDGE_TABS, buildRsTab(kb), buildLukTab(kb)], [kb]);
  const params = useSearchParams();
  const tab: Omit<KnowledgeTab, 'patterns'> & { patterns: (typeof tabs)[number]['patterns'] } = tabs.find(t => t.id === params.get('tab')) ?? tabs[0];
  const at = Math.max(0, tab.patterns.findIndex(p => p.id === params.get('p')));
  const pattern = tab.patterns[at];
  const rs = 'rs' in pattern ? (pattern as RsPattern) : null;
  const link = tab.scanLink ?? RS_LINKS[tab.id];
  const prev = tab.patterns[at - 1], next = tab.patterns[at + 1];

  // มือถือ: เลื่อนแถวแท็บให้เห็นแท็บที่เลือก (เลื่อนเฉพาะแถวนี้ ไม่ขยับทั้งหน้า)
  const rowRef = useRef<HTMLDivElement>(null), topRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current, on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [tab.id]);

  function step(id: string) {
    go(tab.id, id);
    topRef.current?.scrollIntoView({ block: 'start' });
  }

  return (
    <>
      <div ref={rowRef} className="relative flex overflow-x-auto overflow-y-hidden border-b border-white/[0.12]" role="group" aria-label="หัวข้อ" data-testid="kb-tabs">
        {tabs.map(t => (
          <button key={t.id} type="button" onClick={() => go(t.id, t.patterns[0].id)} aria-pressed={t.id === tab.id}
            className={`min-h-12 shrink-0 whitespace-nowrap border-b-[3px] px-4 text-[16px] font-bold ${t.id === tab.id ? 'border-[#338ced] text-white' : 'border-transparent text-white/60 hover:text-white'}`}>
            {t.label}
          </button>
        ))}
      </div>

      <p className="max-w-[1000px] text-[16px] leading-[1.75] text-white/75">{tab.intro}</p>

      <div ref={topRef} className="scroll-mt-4">
        {tab.cycle ? (
          <ol className="grid grid-cols-2 gap-2 md:max-[1179px]:grid-cols-3 min-[1180px]:grid-cols-6" aria-label="ลำดับวงจร" data-testid="kb-cycle">
            {tab.patterns.map((p, i) => (
              <li key={p.id} className="relative">
                <button type="button" onClick={() => go(tab.id, p.id)} aria-pressed={i === at}
                  className={`flex h-full min-h-11 w-full flex-col items-start rounded-lg border px-3 py-2 text-left ${i === at ? 'border-[#7F77DD] bg-[#7F77DD]/25 text-white' : 'border-white/[0.1] bg-white/[0.03] text-white/75 hover:text-white'}`}>
                  <span className="text-[15px] font-bold leading-snug">{i + 1}. {p.name}</span>
                  <span className="text-[14px] leading-snug text-white/65">{'thaiName' in p ? p.thaiName : ''}</span>
                </button>
                {i < tab.patterns.length - 1 && <span className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 text-[15px] text-white/70 min-[1180px]:block" aria-hidden>›</span>}
              </li>
            ))}
          </ol>
        ) : tab.patterns.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="รูปแบบ" data-testid="kb-pills">
            {tab.patterns.map((p, i) => (
              <button key={p.id} type="button" onClick={() => go(tab.id, p.id)} aria-pressed={i === at}
                className={`min-h-11 rounded-full border px-4 text-[15px] font-medium ${i === at ? 'border-[#7F77DD] bg-[#7F77DD]/30 text-white' : 'border-white/[0.1] bg-white/[0.03] text-white/70 hover:text-white'}`}>
                {p.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1.25fr)_minmax(420px,1fr)]">
        <KnowledgeChart shape={pattern.shape} markers={pattern.markers} zones={pattern.zones} maLines={tab.maLines} lines={rs?.rs.lines} legend={rs?.rs.legend} />
        {rs ? <KnowledgeRsCard pattern={rs} /> : <KnowledgePatternCard pattern={pattern} />}
      </div>

      {tab.patterns.length > 1 && (
        <nav className="grid grid-cols-2 gap-3" aria-label="รูปแบบก่อนหน้า / ถัดไป">
          {([[prev, 'ก่อนหน้า', 'text-left'], [next, 'ถัดไป', 'col-start-2 text-right']] as const).map(([p, label, cls]) => p && (
            <button key={label} type="button" onClick={() => step(p.id)} className={`min-h-14 min-w-0 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2 hover:bg-white/[0.07] ${cls}`}>
              <span className="block text-[14px] text-white/60">{label === 'ก่อนหน้า' ? `← ${label}` : `${label} →`}</span>
              <span className="block text-[16px] font-semibold text-white">{p.name}</span>
            </button>
          ))}
        </nav>
      )}

      {tab.showRelationshipTable && <KnowledgeRelationshipTable onJumpToStage={id => go('market-stage', id)} />}

      <footer className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.08] pt-3">
        {link && <Link href={link.href} className="inline-flex min-h-11 items-center text-[16px] font-semibold text-[#7dd3fc] hover:underline" data-testid="kb-scan-link">{link.label} →</Link>}
        {tab.source && <p className="text-[14px] leading-relaxed text-white/60" data-testid="kb-tab-source">ที่มา: {tab.source}</p>}
      </footer>
    </>
  );
}
