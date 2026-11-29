'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signedPct, type OvGroup, type OvGroups, type OvLeader, type OvLeaders, type OvNear } from '@/lib/overviewData';

// Strength / Weakness / ผู้นำ (Overview v2) — ข้อมูลปิดตลาดจาก overview.json (build_overview.py)
// เกณฑ์ที่แสดงมาจากไฟล์ (groups.filter/criteria, leaders.criteria) ไม่ hard-code ในหน้าเว็บ
// % รายกลุ่มแบบสดยังอยู่ที่ Sector Map

type Tab = 's' | 'w' | 'l';

const pctCls = (x: number | null) => (x == null ? 'text-white/40' : x > 0 ? 'text-[#86efac]' : x < 0 ? 'text-[#fca5a5]' : 'text-white/50');

function GroupCard({ r, rank, side }: { r: OvGroup; rank: number; side: 'strength' | 'weakness' }) {
  const chips = side === 'strength' ? r.top4 : r.bot4;
  const share = side === 'strength' ? `ขึ้น ${r.up}/${r.n} ตัว` : `ลง ${r.down}/${r.n} ตัว`;
  return (
    <div className={`bg-[#10131b] border rounded-lg p-3 ${side === 'strength' ? 'border-[#065f46]' : 'border-[#7f1d1d]'}`}>
      <p className={`text-[12px] font-bold ${side === 'strength' ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'}`}>#{rank}</p>
      <p className="text-[16px] font-bold text-white/90 mt-0.5">{r.g}</p>
      <p className="text-[13px] text-white/55 mt-0.5">
        ค่ากลาง <b className={pctCls(r.med)}>{signedPct(r.med)}</b> · เทียบ SET <b className={pctCls(r.medVsSet)}>{signedPct(r.medVsSet)}</b> · {share}
      </p>
      <p className="text-[12px] text-white/40 mt-0.5">5 วันเทียบ SET <span className={pctCls(r.med5VsSet)}>{signedPct(r.med5VsSet)}</span></p>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {chips.map(c => (
            <Link
              key={c.t}
              href={`/stock/${c.t}`}
              title={c.leader ? 'อยู่ในรายชื่อผู้นำวันนี้' : undefined}
              className={`text-[13px] font-semibold rounded-md px-2 py-0.5 ${side === 'strength' ? 'text-[#86efac] bg-[#0f241c]' : 'text-[#fca5a5] bg-[#2a1114]'} ${c.leader ? 'ring-1 ring-[#22c55e]' : ''}`}
            >
              {c.t} {signedPct(c.chg)}{c.leader ? ' ★' : ''}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function nearText(n: OvNear): string {
  const vs = `เทียบ SET ${signedPct(n.medVsSet)}`;
  if (n.missing === 'share' && n.share != null && n.need != null) {
    const w = n.side === 'strength' ? 'ขึ้น' : 'ลง';
    return `${n.g} ${vs} · ${w} ${Math.round(n.share * 100)}% (ต้อง ≥ ${Math.round(n.need * 100)}%)`;
  }
  if (n.missing === 'med_vs_set' && n.need != null) {
    return `${n.g} ${vs} (ต้อง ${n.need > 0 ? '≥ +' : '≤ −'}${Math.abs(n.need)}%)`;
  }
  return `${n.g} ${vs}`;
}

function GroupsPane({ groups, side }: { groups: OvGroups; side: 'strength' | 'weakness' }) {
  const rows = groups.rows.filter(r => r.status === side);
  if (side === 'weakness') rows.sort((a, b) => (a.medVsSet ?? 0) - (b.medVsSet ?? 0));
  const near = groups.near.filter(n => n.side === side);
  return (
    <>
      {rows.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-3">
          {rows.map((r, i) => <GroupCard key={r.g} r={r} rank={i + 1} side={side} />)}
        </div>
      ) : (
        <div className="mt-3 p-4 text-center border border-dashed border-white/[0.12] rounded-lg text-[14px] text-white/55">
          วันนี้ไม่มีกลุ่ม{side === 'strength' ? 'แข็งกว่าตลาด' : 'อ่อนกว่าตลาด'}ชัดเจน
        </div>
      )}
      {near.length > 0 && (
        <p className="mt-2.5 text-[13px] text-white/50">เกือบผ่าน: {near.map(nearText).join(' · ')}</p>
      )}
    </>
  );
}

function tagView(r: OvLeader) {
  const out: { text: string; cls: string; title?: string }[] = [];
  if (r.tag === 'up') out.push({ text: '▲ ขึ้นแรง', cls: 'text-[#86efac] bg-[#0f241c]' });
  if (r.tag === 'rest') {
    out.push({ text: `พักตัว · เหนือ EMA10 ${signedPct(r.ema10Dist, 1)}`, cls: 'text-white/70 bg-white/[0.06]' });
  }
  if (r.tag === 'below_ema10') out.push({ text: '⚠ หลุด EMA10', cls: 'text-[#fcd34d] bg-[#2a2010]' });
  if (r.pp) {
    const parts = [`เพิ่มทุน PP${r.pp.date ? ` ${r.pp.date}` : ''}`];
    if (r.pp.price != null) parts.push(`ราคา ${r.pp.price}`);
    if (r.pp.discountPct != null) parts.push(`${signedPct(r.pp.discountPct, 1)} จากราคาปิด`);
    out.push({ text: 'PP ⚠', cls: 'text-[#fcd34d] bg-[#2a2010]', title: parts.join(' · ') });
  }
  return out;
}

function LeadersPane({ leaders }: { leaders: OvLeaders }) {
  const top = leaders.rows.slice(0, 10);
  if (!top.length) {
    return <div className="mt-3 p-4 text-center border border-dashed border-white/[0.12] rounded-lg text-[14px] text-white/55">วันนี้ไม่มีหุ้นผ่านเกณฑ์ผู้นำ</div>;
  }
  return (
    <>
      {/* มือถือ: รายการ 2 บรรทัดต่อหุ้น (ตารางกว้างเกินจอ ป้ายจะหลุดขอบ) */}
      <ul className="md:hidden mt-2 divide-y divide-white/[0.05]">
        {top.map(r => (
          <li key={r.t} className="py-2">
            <div className="flex items-center gap-2 text-[14px]">
              <Link href={`/stock/${r.t}`} className="font-bold text-white hover:text-[#7dd3fc]">{r.t}</Link>
              <span className={`text-[12px] font-bold px-1.5 py-0.5 rounded ${r.stage === 'S.Bull' ? 'bg-[#064e3b] text-[#a7f3d0]' : 'bg-[#14532d] text-[#bbf7d0]'}`}>{r.stage ?? '—'}</span>
              <span className="text-white/55 text-[13px]">RS {r.rs ?? '—'}</span>
              <span className={`ml-auto tabular-nums ${pctCls(r.chg)}`}>{signedPct(r.chg)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1 mt-1 text-[12px] text-white/45">
              <span>{r.grp ?? '—'} · ห่าง high {signedPct(r.distHigh, 1)}</span>
              {tagView(r).map(t => (
                <span key={t.text} title={t.title} className={`font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${t.cls}`}>{t.text}</span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden md:block overflow-x-auto mt-2 -mx-1 px-1">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="text-[12px] text-white/40 text-left">
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07]">TICKER</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07]">กลุ่ม</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07]">Stage</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07] text-right">RS</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07] text-right">วันนี้ %</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07] text-right">ห่าง high</th>
              <th className="font-semibold py-1.5 px-2 border-b border-white/[0.07]">ป้าย</th>
            </tr>
          </thead>
          <tbody>
            {top.map(r => (
              <tr key={r.t} className="text-[14px] border-b border-white/[0.04]">
                <td className="py-2 px-2"><Link href={`/stock/${r.t}`} className="font-bold text-white hover:text-[#7dd3fc]">{r.t}</Link></td>
                <td className="py-2 px-2 text-[13px] text-white/55">{r.grp ?? '—'}</td>
                <td className="py-2 px-2">
                  <span className={`text-[12px] font-bold px-2 py-0.5 rounded-md ${r.stage === 'S.Bull' ? 'bg-[#064e3b] text-[#a7f3d0]' : 'bg-[#14532d] text-[#bbf7d0]'}`}>{r.stage ?? '—'}</span>
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-white/80">{r.rs ?? '—'}</td>
                <td className={`py-2 px-2 text-right tabular-nums ${pctCls(r.chg)}`}>{signedPct(r.chg)}</td>
                <td className="py-2 px-2 text-right tabular-nums text-white/60">{signedPct(r.distHigh, 1)}</td>
                <td className="py-2 px-2">
                  <div className="flex flex-wrap gap-1">
                    {tagView(r).map(t => (
                      <span key={t.text} title={t.title} className={`text-[12px] font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${t.cls}`}>{t.text}</span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px] text-white/50">แสดง 10 อันดับแรก · ทั้งหมด {leaders.total} ตัว</p>
      {leaders.criteriaText && <p className="mt-1 text-[12px] text-white/35">เกณฑ์: {leaders.criteriaText}</p>}
    </>
  );
}

export default function StrengthWeaknessCard({ groups, leaders, asOfLabel }: {
  groups: OvGroups | null; leaders: OvLeaders | null; asOfLabel: string | null;
}) {
  const [tab, setTab] = useState<Tab>('s');
  const nS = groups ? groups.rows.filter(r => r.status === 'strength').length : null;
  const nW = groups ? groups.rows.filter(r => r.status === 'weakness').length : null;
  const tabs: { k: Tab; label: string; on: string }[] = [
    { k: 's', label: `Strength${nS != null ? ` (${nS})` : ''}`, on: 'bg-[#065f46] text-[#d1fae5]' },
    { k: 'w', label: `Weakness${nW != null ? ` (${nW})` : ''}`, on: 'bg-[#7f1d1d] text-[#fee2e2]' },
    { k: 'l', label: `ผู้นำ${leaders ? ` (${leaders.total})` : ''}`, on: 'bg-[#1e3a8a] text-[#dbeafe]' },
  ];
  const empty = (what: string) => (
    <div className="mt-3 p-4 text-center border border-dashed border-white/[0.12] rounded-lg text-[14px] text-white/55">ยังไม่มีข้อมูล{what}</div>
  );
  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-5" data-testid="home-strength-weakness">
      <div className="flex justify-between items-start gap-3 flex-wrap">
        <div>
          <h2 className="text-[13px] font-semibold text-white">Strength / Weakness / ผู้นำ</h2>
          <p className="text-[12px] text-white/40 mt-0.5">ข้อมูลปิดตลาด{asOfLabel ? ` · ณ ปิด ${asOfLabel}` : ''} · <Link href="/sector" className="text-[#7dd3fc] hover:underline">% รายกลุ่มแบบสด → Sector Map</Link></p>
        </div>
        <div className="flex gap-1 bg-[#10131b] border border-white/[0.07] rounded-lg p-0.5" role="tablist">
          {tabs.map(t => (
            <button
              key={t.k}
              type="button"
              role="tab"
              aria-selected={tab === t.k}
              onClick={() => setTab(t.k)}
              className={`text-[13px] font-semibold px-3 py-1 rounded-md transition-colors ${tab === t.k ? t.on : 'text-white/50 hover:text-white/80'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {tab === 's' && (groups ? <GroupsPane groups={groups} side="strength" /> : empty('กลุ่ม'))}
      {tab === 'w' && (groups ? <GroupsPane groups={groups} side="weakness" /> : empty('กลุ่ม'))}
      {tab === 'l' && (leaders ? <LeadersPane leaders={leaders} /> : empty('ผู้นำ'))}
      {tab !== 'l' && groups?.criteriaText && (
        <p className="mt-3 text-[12px] text-white/35">
          ★ = อยู่ในรายชื่อผู้นำวันนี้ · {groups.criteriaText}
          {groups.skipped.length > 0 && ` · ไม่จัดอันดับ ${groups.skipped.length} กลุ่ม (สมาชิกไม่ถึงเกณฑ์)`}
        </p>
      )}
      <p className="mt-2.5 text-[14px]">
        <span className="text-white/55">หุ้นแข็งต่อเนื่อง (RS สูงสุด) · </span>
        <Link href="/rs-leaders" className="text-[#7dd3fc] font-semibold hover:underline">ดูใน RS Leaders →</Link>
      </p>
    </div>
  );
}
