// ส่วนบนของหน้า Report Card แบบเหตุการณ์: สรุปผล · แถบ "ตอนนี้" · การ์ดคำถาม 3 ใบ · กราฟแท่งแนวนอน (server components ล้วน)
import Link from 'next/link';
import type { ReactNode } from 'react';

import { asPoints, fmtRate, nowTone, type Grade, type RcSummary } from '@/lib/rcEvents';
import type { BarItem } from '@/lib/rcFilter';
import { sortBars } from '@/lib/rcFilter';
import { CARD, Ret, SmallBadge } from '@/components/reportCard/EventsUi';
import RegimeLabel from '@/components/reportCard/RegimeLabel';
import { thaiizeStatuses } from '@/lib/rcNames';

const GRADE_STYLE: Record<Grade, { bg: string; fg: string }> = {
  good: { bg: '#064e3b', fg: '#a7f3d0' }, ok: { bg: '#3b2f0b', fg: '#fde68a' }, mixed: { bg: '#3b2f0b', fg: '#fde68a' },
  bad: { bg: '#450a0a', fg: '#fecaca' }, na: { bg: '#1f2937', fg: '#d1d5db' },
};
const NOW_STYLE = {
  red: { bg: '#2a1114', bd: '#7f1d1d', fg: '#fecaca' }, amber: { bg: '#2a2008', bd: '#78350f', fg: '#fde68a' },
  green: { bg: '#06281e', bd: '#065f46', fg: '#a7f3d0' }, gray: { bg: '#161a23', bd: '#2b3140', fg: '#d1d5db' },
};

/** verdict (ตัวใหญ่) + detail + แถบ now (null → ไม่แสดง) · summary = null → ไม่แสดงทั้งส่วน */
export function SummaryHead({ summary }: { summary: RcSummary | null }) {
  if (!summary) return null;
  const tone = NOW_STYLE[nowTone(summary.now)];
  return (
    <section className={`${CARD} p-4`} data-testid="rce-summary">
      <div className="text-[12px] font-semibold tracking-wide text-white/50">สรุปผล</div>
      <div className="mt-1 text-[20px] font-bold leading-snug text-white" data-testid="rce-verdict">{summary.verdict}</div>
      {summary.detail && <p className="mt-1.5 text-[14px] text-white/75" data-testid="rce-detail">{summary.detail}</p>}
      {summary.now && (
        <div className="mt-3 rounded-lg border px-3 py-2 text-[14px]" style={{ background: tone.bg, borderColor: tone.bd, color: tone.fg }} data-testid="rce-now">
          {summary.now}
        </div>
      )}
    </section>
  );
}

/** ลิงก์ไปแท็บที่ตรงกันใน Knowledge Base (แสดงเสมอ ไม่ขึ้นกับว่าไฟล์มี summary แล้วหรือยัง) */
export function KbLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="mt-1 inline-block text-[13px] text-[#7dd3fc] hover:underline" data-testid="rce-kb">{label} → Knowledge Base</Link>;
}

/** การ์ดคำถาม (จาก summary.cards) · ส่วนต่างเทียบ SET แสดงหน่วย "จุด" */
export function QuestionCards({ summary }: { summary: RcSummary | null }) {
  if (!summary || !summary.cards.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3" data-testid="rce-cards">
      {summary.cards.map((c, i) => {
        const g = GRADE_STYLE[c.grade];
        const value = c.key === 'beat_set' ? asPoints(c.value) : c.value;
        return (
          <div key={c.key} className={`${CARD} p-4`} data-testid={`rce-q-${c.key}`} data-grade={c.grade}>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-white/45">{i + 1}</span>
              <span className="rounded-md px-2 py-0.5 text-[12px] font-bold" style={{ background: g.bg, color: g.fg }}>{c.gradeLabel}</span>
            </div>
            <div className="mt-1 text-[15px] font-bold text-white">{c.question}</div>
            <div className="mt-1.5 text-[26px] font-bold leading-tight text-white">{value}</div>
            {c.valueLabel && <div className="text-[12px] text-white/45">{c.valueLabel}</div>}
            {c.note && <p className="mt-2 text-[13px] text-white/60">{thaiizeStatuses(c.note)}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** กราฟแท่งแนวนอน: ความยาว = win% · เส้นกลาง 50% · ดี → แย่ · ตัวอย่างน้อย = จาง + ป้าย */
export function HBars({ title, sub, items, testid, regimeRule }: { title: string; sub: ReactNode; items: BarItem[]; testid: string; regimeRule?: string | null }) {
  if (!items.length) return null;
  return (
    <section className={`${CARD} p-4`} data-testid={testid}>
      <h2 className="text-[15px] font-extrabold text-white">{title}</h2>
      <div className="mt-0.5 text-[13px] text-white/50">{sub}</div>
      <div className="mt-3 space-y-1">
        {sortBars(items).map(it => (
          <div key={it.key} className={`grid grid-cols-1 items-center gap-x-3 gap-y-0.5 py-1 sm:grid-cols-[170px_1fr_150px] ${it.small ? 'opacity-60' : ''}`} data-bar={it.key}>
            <div className="text-[14px] leading-tight text-white/85">
              {it.regimeCode
                ? <RegimeLabel code={it.regimeCode} rule={regimeRule} />
                : it.href
                  ? <Link href={it.href} className="hover:underline hover:text-white" data-testid={`rce-bar-link-${it.key}`}>{it.label}</Link>
                  : it.label}
              <span className="block text-[12px] text-white/40">{it.sub ? `${it.sub} · ` : ''}{it.n} ครั้ง<SmallBadge show={it.small} /></span>
            </div>
            <div className="relative h-[18px] rounded bg-white/[0.06]" role="img" aria-label={`ชนะ ${fmtRate(it.win)}`}>
              <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.max(0, Math.min(100, it.win ?? 0))}%`, background: '#338ced', opacity: it.small ? 0.45 : 1 }} />
              <div className="absolute -inset-y-[3px] left-1/2 w-[2px] bg-white/40" />
            </div>
            <div className="text-[13px] text-white/70 sm:text-right">
              ชนะ <b className="text-white">{fmtRate(it.win)}</b> · เฉลี่ย <Ret v={it.avg} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

