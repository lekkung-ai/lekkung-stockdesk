'use client';

import type { KnowledgePattern } from '@/lib/knowledge/patterns';

/** การ์ดอธิบายของแท็บเดิม: คืออะไร → ตามต้นตำรับ → สแกนของเราเช็คอะไร → จุดเข้า → จุดระวัง */
export default function KnowledgePatternCard({ pattern: p }: { pattern: KnowledgePattern }) {
  return (
    <article className="min-w-0 space-y-6 rounded-xl border border-white/[0.07] bg-[#13161e] p-4 md:p-6" data-testid="kb-card">
      <div>
        <h2 className="mb-2 text-[18px] font-bold text-white">{p.name}</h2>
        <p className="text-[16px] leading-[1.75] text-white/85">{p.description}</p>
      </div>
      <Part title="ตามต้นตำรับ" items={p.original} cls="text-[#7dd3fc]" />
      {p.phaseTable && (
        <div className="space-y-4" data-testid="kb-phases">
          {p.phaseTable.map((r, i) => (
            <div key={r.phase} className="border-l-2 border-white/15 pl-4">
              <h3 className="text-[17px] font-bold text-white">{i + 1}. {r.phase}</h3>
              <p className="mt-1 text-[16px] leading-[1.75] text-white/80">{r.priceBehavior}</p>
              <p className="mt-1 text-[16px] leading-[1.75] text-white/65">{r.note}</p>
            </div>
          ))}
        </div>
      )}
      <Part title="สแกนของเราเช็คอะไร" items={p.checklist} cls="text-white" />
      <Part title="จุดเข้า" items={p.entry} cls="text-emerald-400" />
      <Part title="จุดระวัง" items={p.failure} cls="text-rose-400" />
    </article>
  );
}

function Part({ title, items, cls }: { title: string; items?: string[]; cls: string }) {
  if (!items?.length) return null;
  return (
    <section>
      <h3 className={`mb-2 text-[17px] font-bold ${cls}`}>{title}</h3>
      <ul className="list-disc space-y-1.5 pl-5 text-[16px] leading-[1.75] text-white/80 marker:text-white/40">
        {items.map(x => <li key={x}>{x}</li>)}
      </ul>
    </section>
  );
}
