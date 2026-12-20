'use client';

// รายชื่อหุ้นในกลุ่มของ /sector (กางจากแถวกลุ่ม) — ตาราง 1 แถว/หุ้น · เรียงได้ · ตัวกรอง 2 ปุ่ม · 15 แถวแรก + ดูทั้งหมด · แถวค่ากลาง PE / PBV
// หัวตารางติดบน (sticky) ต่อใต้หัวตารางกลุ่ม: ตารางกลุ่มตั้งตัวแปร CSS --gth = ความสูงหัวตารางกลุ่ม → ที่นี่ top = ค่านั้น
// ห้ามมี overflow (hidden/auto) ครอบตารางนี้ — sticky จะหยุดทำงาน
import { useMemo, useState } from 'react';
import Link from 'next/link';
import TipTh from './TipTh';
import type { RankGroup, RankMember } from '@/lib/sectorRank';
import {
  DEFAULT_MEMBER_SORT, MEMBER_MIN_ADTV_MB, MEMBER_PAGE, PAYOUT_HIGH_PCT, ROE_GOOD_PCT, filterMembers, nextSort, sortMembers,
  type MemberFilters, type MemberSort, type MemberSortKey,
} from '@/lib/sectorMembers';
import { PBV_MEDIAN_MAX, PE_MEDIAN_MAX } from '@/lib/valuationRange';

const RED = '#e76624';
const ROE_GREEN = '#1D9E75';

interface Chip { c: string; bg: string; bd: string }
const CHIP: Record<string, Chip> = {
  'S.Bull': { c: '#35d6b3', bg: 'rgba(0,168,136,0.22)', bd: 'rgba(0,168,136,0.6)' },
  Bull: { c: '#3fc9aa', bg: 'rgba(0,168,136,0.12)', bd: 'rgba(0,168,136,0.4)' },
  Accumulation: { c: '#7db9f5', bg: 'rgba(51,140,237,0.14)', bd: 'rgba(51,140,237,0.5)' },
  Recovery: { c: '#e6c64c', bg: 'rgba(230,198,76,0.12)', bd: 'rgba(230,198,76,0.45)' },
  Warning: { c: '#f08a52', bg: 'rgba(231,102,36,0.14)', bd: 'rgba(231,102,36,0.55)' },
  Distribution: { c: 'rgba(239,83,80,0.8)', bg: 'rgba(239,83,80,0.07)', bd: 'rgba(239,83,80,0.28)' },
  Bear: { c: 'rgba(239,83,80,0.7)', bg: 'rgba(239,83,80,0.05)', bd: 'rgba(239,83,80,0.22)' },
};
const CHIP_NA: Chip = { c: 'rgba(255,255,255,0.5)', bg: 'rgba(255,255,255,0.04)', bd: 'rgba(255,255,255,0.12)' };
const STAGE_SHORT: Record<string, string> = { Accumulation: 'Accum', Distribution: 'Dist', Recovery: 'Recov', Warning: 'Warn' };

const Dash = () => <span className="text-white/35">—</span>;

function StageChip({ s }: { s: string | null }) {
  if (s == null) return <Dash />;
  const k = CHIP[s] ?? CHIP_NA;
  return (
    <span className="inline-block min-w-[90px] max-[640px]:min-w-0 rounded-full border px-[10px] max-[640px]:px-[5px] py-0.5 text-center text-[13px] font-semibold" style={{ color: k.c, background: k.bg, borderColor: k.bd }} title={s}>
      <span className="max-[640px]:hidden">{s}</span>
      <span className="hidden max-[640px]:inline">{STAGE_SHORT[s] ?? s}</span>
    </span>
  );
}

const fmtAdtv = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const COL_TIP: Record<MemberSortKey, string> = {
  t: 'ชื่อหุ้น · คลิกชื่อเพื่อเปิดหน้ารายตัว · ★ = ผู้นำตามนิยามการ์ด Overview',
  rs: 'RS หุ้น คะแนน 1–99 จากผลตอบแทน 3–12 เดือนเทียบทั้งตลาด · มากกว่า = แข็งกว่า',
  stage: 'Stage ที่หน้าเว็บแสดง = ค่ายืนยันแล้ว (ถ้ายังไม่มีค่ายืนยันใช้ค่าเดิม) · เรียงจากขาขึ้นแรง (S.Bull / Bull) ไปขาลง',
  ema: 'ราคาปิดเหนือเส้น EMA50 หรือไม่ (✓ = เหนือ · – = ไม่เหนือ)',
  pe: `PE น้อย = ถูกกว่า · กดครั้งแรกเรียงน้อย→มาก · ค่า ≤ 0 และ "—" อยู่ท้าย · ค่ากลางของกลุ่มคิดเฉพาะ PE ที่ 0–${PE_MEDIAN_MAX}`,
  pbv: `PBV น้อย = ถูกกว่า · กดครั้งแรกเรียงน้อย→มาก · ค่า ≤ 0 และ "—" อยู่ท้าย · ค่ากลางของกลุ่มคิดเฉพาะ PBV ที่ 0–${PBV_MEDIAN_MAX}`,
  dy: 'ปันผลย้อนหลัง 12 เดือน ÷ ราคา (Settrade · ไม่มีใช้ TradingView) · มาก = ผลตอบแทนปันผลสูง · กดครั้งแรกเรียงมาก→น้อย · "—" อยู่ท้าย · TV ตัวยก = ค่าจาก TradingView',
  payout: `ปันผลที่จ่าย ÷ กำไรปีงบล่าสุด · เกิน ${PAYOUT_HIGH_PCT}% = จ่ายปันผลมากกว่ากำไรปีล่าสุด (ตัวเลขสีจาง) · กดครั้งแรกเรียงน้อย→มาก · 0% (ไม่จ่าย) และ "—" อยู่ท้าย`,
  roe: `ROE เป็น % · สีเขียวเมื่อตั้งแต่ ${ROE_GOOD_PCT}% ขึ้นไป · สีส้มเมื่อติดลบ`,
  adtv: 'มูลค่าซื้อขายเฉลี่ยต่อวัน หน่วยล้านบาท (ลบ.)',
};

const TH_BASE = 'sticky z-10 bg-[#1a1f2c] px-2.5 max-[1150px]:px-1.5 py-1.5 align-bottom whitespace-nowrap text-[14px] font-semibold text-white/75 shadow-[0_1px_0_rgba(255,255,255,0.1)] cursor-pointer select-none hover:text-white max-[420px]:px-1';
const TD = 'px-2.5 max-[1150px]:px-1.5 py-1.5 text-right text-[16px] max-[560px]:text-[15px] max-[420px]:text-[14px] tabular-nums whitespace-nowrap border-b border-white/[0.04] max-[420px]:px-1';

function Row({ m }: { m: RankMember }) {
  return (
    <tr className="hover:bg-white/[0.03]">
      <td className={`${TD} !text-left`}>
        {m.leader && <span className="mr-0.5 text-[#00a888]" title="ผู้นำ (นิยามการ์ด Overview)">★</span>}
        <Link href={`/stock/${m.t}`} prefetch={false} className="font-semibold text-white hover:text-[#7db9f5] hover:underline">{m.t}</Link>
      </td>
      <td className={TD}>{m.rs ?? <Dash />}</td>
      <td className={`${TD} !text-left`}><StageChip s={m.stage} /></td>
      <td className={`${TD} w-[72px]`}>
        {m.above == null ? <Dash /> : m.above ? <span className="font-bold text-[#00a888]" title="ราคาปิดเหนือ EMA50">✓</span> : <span className="text-white/35" title="ราคาปิดไม่เหนือ EMA50">–</span>}
      </td>
      <td className={TD}>{m.pe == null ? <Dash /> : <span className={m.pe > PE_MEDIAN_MAX ? 'text-white/35' : undefined} title={m.pe > PE_MEDIAN_MAX ? `PE เกิน ${PE_MEDIAN_MAX} · ไม่ถูกนับในค่ากลางของกลุ่ม` : undefined}>{m.pe.toFixed(1)}</span>}</td>
      <td className={TD}>{m.pbv == null ? <Dash /> : <span className={m.pbv > PBV_MEDIAN_MAX ? 'text-white/35' : undefined} title={m.pbv > PBV_MEDIAN_MAX ? `PBV เกิน ${PBV_MEDIAN_MAX} · ไม่ถูกนับในค่ากลางของกลุ่ม` : undefined}>{m.pbv.toFixed(2)}</span>}</td>
      <td className={`${TD} max-[640px]:hidden`}>
        {m.dy == null ? <Dash /> : <>{m.dy.toFixed(2)}%{m.dyTv && <sup className="ml-0.5 text-[12px] font-medium text-white/45" title="ค่านี้มาจาก TradingView (Settrade ไม่มีข้อมูล)">TV</sup>}</>}
      </td>
      <td className={`${TD} max-[640px]:hidden max-[1150px]:!hidden`}>
        {m.payout == null ? <Dash /> : <span className={m.payout > PAYOUT_HIGH_PCT ? 'text-white/35' : undefined} title={m.payout > PAYOUT_HIGH_PCT ? `Payout เกิน ${PAYOUT_HIGH_PCT}% · จ่ายปันผลมากกว่ากำไรปีล่าสุด` : undefined}>{m.payout.toFixed(1)}%</span>}
      </td>
      <td className={`${TD} max-[640px]:hidden`}>{m.roe == null ? <Dash /> : <span style={{ color: m.roe >= ROE_GOOD_PCT ? ROE_GREEN : m.roe < 0 ? RED : undefined }}>{m.roe < 0 ? '−' : ''}{Math.abs(m.roe).toFixed(1)}%</span>}</td>
      <td className={`${TD} max-[640px]:hidden`}>{m.adtv == null ? <Dash /> : fmtAdtv(m.adtv)}</td>
    </tr>
  );
}

export default function SectorMembersTable({ g, asOf }: { g: RankGroup; asOf: string }) {
  const [sort, setSort] = useState<MemberSort>(DEFAULT_MEMBER_SORT);
  const [f, setF] = useState<MemberFilters>({ liquid: false, uptrend: false });
  const [all, setAll] = useState(false);

  const rows = useMemo(() => sortMembers(filterMembers(g.members, f), sort), [g.members, f, sort]);
  const shown = all ? rows : rows.slice(0, MEMBER_PAGE);

  const onSort = (col: MemberSortKey) => { setSort(s => nextSort(s, col)); setAll(false); };
  const toggle = (k: keyof MemberFilters) => { setF(x => ({ ...x, [k]: !x[k] })); setAll(false); };

  const th = (col: MemberSortKey, label: string, o: { left?: boolean; cls?: string; sub?: string } = {}) => {
    const active = sort.col === col;
    return (
      <TipTh
        tip={COL_TIP[col]}
        align={o.left ? 'left' : 'right'}
        onClick={() => onSort(col)}
        data-mcol={col}
        aria-sort={active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}
        className={`${TH_BASE} ${o.left ? 'text-left' : 'text-right'} ${o.cls ?? ''}`}
        style={{ top: 'calc(var(--gth, 0px) - 1px)' }}
      >
        <span className={active ? 'text-white' : ''}>{label}{active ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}</span>
        {o.sub && <span className="block text-[13px] font-medium text-white/45 max-[640px]:hidden">{o.sub}</span>}
      </TipTh>
    );
  };

  const btn = (k: keyof MemberFilters, label: string, title: string) => (
    <button
      type="button"
      onClick={() => toggle(k)}
      aria-pressed={f[k]}
      title={title}
      data-filter={k}
      className={`rounded-lg border px-3 py-1 text-[14px] ${f[k] ? 'border-[#338ced]/50 bg-[#338ced]/15 text-[#7db9f5]' : 'border-white/10 bg-white/[0.04] text-white/50 hover:bg-white/[0.08] hover:text-white'}`}
    >
      {label}
    </button>
  );

  return (
    <div data-testid="group-members">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h3 className="text-[16px] font-semibold text-white">รายชื่อใน {g.name}<span className="ml-1.5 text-[14px] font-normal text-white/50">สมาชิก {g.total} ตัว</span></h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {btn('liquid', `สภาพคล่องพอ (ADTV ≥ ${MEMBER_MIN_ADTV_MB} ลบ.)`, `แสดงเฉพาะหุ้นที่มูลค่าซื้อขายเฉลี่ยต่อวัน ≥ ${MEMBER_MIN_ADTV_MB} ลบ. (ไม่มีข้อมูล = ไม่ผ่าน) · เกณฑ์เดียวกับตัวกรองสภาพคล่องของหน้าสแกนอื่น`)}
          {btn('uptrend', 'เฉพาะขาขึ้น (S.Bull/Bull/Accumulation)', 'แสดงเฉพาะหุ้นที่ Stage (ค่ายืนยัน) เป็น S.Bull / Bull / Accumulation')}
          <span className="text-[14px] text-white/50" data-testid="members-count">แสดง <b className="font-semibold text-white/80">{shown.length}</b> จาก <b className="font-semibold text-white/80">{rows.length}</b> ตัว{rows.length !== g.total && <span className="text-white/35"> (ทั้งกลุ่ม {g.total})</span>}</span>
        </div>
      </div>
      <p className="mb-2 text-[13px] leading-relaxed text-white/50" data-testid="members-meaning">
        ตัวเลขทุกค่า ณ ปิด {asOf} · RS มาก = แข็ง · PE / PBV น้อย = ถูกกว่า (กดครั้งแรกเรียงน้อย→มาก · ค่า ≤ 0 และ &quot;—&quot; อยู่ท้าย) · ★ ผู้นำ · ✓ ราคาปิดเหนือ EMA50 · Stage = ค่ายืนยัน ·
        ROE สีเขียว = ตั้งแต่ {ROE_GOOD_PCT}% ขึ้นไป · สีส้ม = ติดลบ · Div Yield = ปันผลย้อนหลัง 12 เดือน ÷ ราคา (ตัวยก TV = ใช้ค่าจาก TradingView เพราะ Settrade ไม่มีข้อมูล) ·
        Payout = ปันผล ÷ กำไรปีล่าสุด (เกิน {PAYOUT_HIGH_PCT}% สีจาง = จ่ายมากกว่ากำไร · 0% และ &quot;—&quot; อยู่ท้าย)
      </p>

      <div className="rounded-[10px] border border-white/[0.08] bg-black/20">
        <table className="w-full border-separate border-spacing-0" data-testid="members-table">
          <thead>
            <tr>
              {th('t', 'หุ้น', { left: true, cls: 'rounded-tl-[9px]' })}
              {th('rs', 'RS')}
              {th('stage', 'Stage', { left: true })}
              {th('ema', 'EMA50', { cls: 'w-[72px]' })}
              {th('pe', 'PE')}
              {th('pbv', 'PBV')}
              {th('dy', 'Div Yield', { cls: 'max-[640px]:hidden' })}
              {th('payout', 'Payout', { cls: 'max-[640px]:hidden max-[1150px]:!hidden' })}
              {th('roe', 'ROE', { cls: 'max-[640px]:hidden' })}
              {th('adtv', 'ADTV', { cls: 'max-[640px]:hidden rounded-tr-[9px]', sub: 'ลบ.' })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0
              ? <tr><td colSpan={10} className="py-4 text-center text-[14px] text-white/50">ไม่มีหุ้นที่ผ่านตัวกรอง</td></tr>
              : shown.map(m => <Row key={m.t} m={m} />)}
          </tbody>
          <tfoot>
            <tr className="bg-white/[0.05] text-[16px] max-[560px]:text-[15px] font-semibold">
              <td colSpan={4} className="border-t border-white/15 px-2.5 py-1.5 text-left leading-snug max-[420px]:px-1">
                ค่ากลางของกลุ่ม <small className="text-[13px] font-normal text-white/50">(ทั้ง {g.total} ตัว · ไม่ขึ้นกับตัวกรอง)</small>
              </td>
              <td className="border-t border-white/15 px-2.5 py-1.5 text-right tabular-nums max-[420px]:px-1" data-testid="median-pe">
                {g.pe.median != null ? `${g.pe.median.toFixed(1)}x` : '—'}<small className="block text-[13px] font-normal text-white/50">n={g.pe.n}</small>
              </td>
              <td className="border-t border-white/15 px-2.5 py-1.5 text-right tabular-nums max-[420px]:px-1" data-testid="median-pbv">
                {g.pbv.median != null ? `${g.pbv.median.toFixed(2)}x` : '—'}<small className="block text-[13px] font-normal text-white/50">n={g.pbv.n}</small>
              </td>
              <td className="border-t border-white/15 max-[640px]:hidden" />
              <td className="border-t border-white/15 max-[640px]:hidden max-[1150px]:!hidden" />
              <td className="border-t border-white/15 max-[640px]:hidden" />
              <td className="border-t border-white/15 max-[640px]:hidden" />
            </tr>
          </tfoot>
        </table>
      </div>

      {rows.length > MEMBER_PAGE && (
        <div className="pt-2 text-center">
          <button type="button" onClick={() => setAll(a => !a)} data-testid="members-more" className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 text-[14px] text-white/60 hover:bg-white/[0.08] hover:text-white">
            {all ? `ย่อเหลือ ${MEMBER_PAGE} แถวแรก` : `ดูทั้งหมด ${rows.length} ตัว`}
          </button>
        </div>
      )}
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/40">
        ค่ากลาง PE นับเฉพาะหุ้นที่ PE อยู่ระหว่าง 0–{PE_MEDIAN_MAX} · ค่ากลาง PBV นับเฉพาะ PBV ระหว่าง 0–{PBV_MEDIAN_MAX} · n = จำนวนหุ้นที่ถูกนับ · วิธีเดียวกับแถวหัว sector · PE / PBV สีจาง = เกินช่วงนี้ จึงไม่ถูกนับ
      </p>
    </div>
  );
}
