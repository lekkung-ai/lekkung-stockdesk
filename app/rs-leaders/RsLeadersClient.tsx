'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import FullWidthPage from '@/components/FullWidthPage';
import { PHASE_NAME, PHASE_NOTE_NOT_MINERVINI, STATUS_INFO, STATUS_NOT_MINERVINI, STATUS_ORDER, isBuyStatus, patternHref, patternName as patternTh, statusLabel, statusTip } from '@/lib/rcNames';
import { formatShortThaiDate } from '@/lib/utils';
import {
  GROUP_RANK, PHASE_INFO, actionSentence, cfgNum, cfgPair, filterStocks, fmtCfgPct, fmtPct, fmtPrice,
  patternAvailability, patternCounts, phaseCondition, phaseDayNumber, phaseHere, phaseKey, phaseNote, phaseNoteWhy, phaseNotes, phaseWhy, patternPhase, sortStocks, statusGroup,
  type PhaseKey, type Rs7Data, type Rs7Pattern, type Rs7Stock,
} from '@/lib/rs7';
import Rs7Chart from './Rs7Chart';

const CARD = 'bg-[#13161e] border border-white/[0.07] rounded-xl';

const STAGE_COLOR: Record<string, { color: string; bg: string }> = {
  'S.Bull': { color: '#1D9E75', bg: 'rgba(29,158,117,.15)' },
  Bull: { color: '#4CAF50', bg: 'rgba(76,175,80,.15)' },
  Recovery: { color: '#EF9F27', bg: 'rgba(239,159,39,.15)' },
  Accumulation: { color: '#378ADD', bg: 'rgba(55,138,221,.15)' },
  Distribution: { color: '#BA7517', bg: 'rgba(186,117,23,.15)' },
  Warning: { color: '#EF9F27', bg: 'rgba(239,159,39,.15)' },
  Bear: { color: '#E24B4A', bg: 'rgba(226,75,74,.15)' },
};

const thaiDate = (iso: string | null | undefined): string => (iso ? `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}` : '-');

/** เกณฑ์ FTD ของระบบ (breadth.json › config) — server ส่งมาเฉพาะ 3 ค่านี้ */
interface FtdRule { minGainPct: number; startDay: number; endDay: number }

export default function RsLeadersClient({ data, ftd }: { data: Rs7Data | null; ftd: FtdRule }) {
  return (
    <FullWidthPage className="space-y-4">
      <div>
        <div className="text-[13px] text-white/75">SCANNER › RS Leaders (Minervini 7)</div>
        <h1 className="mt-1 text-[22px] font-extrabold text-white">RS Leaders · 7 รูปแบบหุ้นผู้นำ</h1>
        <p className="mt-1 text-[13px] text-white/80">
          ดูว่าตลาดอยู่ช่วงไหนของรอบ แล้วหาหุ้นผู้นำที่เหมาะกับช่วงนั้น · ราคา/RS ในตารางจากสแกนล่าสุด
          {data?.asOf && <span className="ml-2 text-white/80 font-semibold" data-testid="rs7-asof">ข้อมูลสแกน {thaiDate(data.asOf)}</span>}
        </p>
      </div>
      {!data && <Empty text="ยังไม่มีข้อมูล RS-7 · จะมาในรอบสแกนถัดไป" />}
      {data && !data.phase && (
        <>
          <Empty text="คำนวณช่วงดัชนีไม่สำเร็จในรอบสแกนล่าสุด · รอรอบสแกนถัดไป" />
          <Warnings warnings={data.warnings} />
        </>
      )}
      {data && data.phase && <Content data={data} ftd={ftd} />}
    </FullWidthPage>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className={`${CARD} p-8 text-center text-[15px] text-white/70`} data-testid="rs7-empty">{text}</div>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <div className="text-[12px] text-white/70 space-y-0.5" data-testid="rs7-warnings">
      {warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
    </div>
  );
}

function Content({ data, ftd }: { data: Rs7Data; ftd: FtdRule }) {
  const phase = data.phase!;
  const key = phaseKey(phase);
  const [filterId, setFilterId] = useState<number | null>(null);
  const counts = useMemo(() => patternCounts(data.stocks), [data.stocks]);
  const rows = useMemo(
    () => sortStocks(filterStocks(data.stocks, filterId), filterId),
    [data.stocks, filterId],
  );

  return (
    <>
      <PhaseCard data={data} />
      {data.series.length > 0 && (
        <section className={`${CARD} p-4`}>
          <h2 className="text-[15px] font-extrabold text-white mb-2">หุ้นที่เข้ารูปแบบ 1–3 ต่อวัน เทียบ SET</h2>
          <Rs7Chart series={data.series} />
        </section>
      )}
      <PatternCards data={data} counts={counts} filterId={filterId} onFilter={setFilterId} />
      <StockTable data={data} rows={rows} filterId={filterId} phase={key} onClear={() => setFilterId(null)} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Criteria data={data} ftd={ftd} />
        <StatusMeaning />
      </div>
      <Warnings warnings={data.warnings} />
    </>
  );
}

// ── การ์ดช่วงดัชนี (อ่านง่าย: สีตามช่วง · ตัวเลขใหญ่ · ประโยค "ทำไม" · "ควรทำ" เป็นกล่องเด่น) ─────────────────────────
const PHASE_PILL: Record<PhaseKey, string> = {
  A: 'bg-[#7f1d1d] text-[#fee2e2]', B: 'bg-[#78350f] text-[#fef3c7]', C: 'bg-[#065f46] text-[#d1fae5]', neutral: 'bg-[#334155] text-[#f1f5f9]',
};
const PHASE_PILL_TEXT: Record<PhaseKey, string> = { A: 'ช่วง A', B: 'ช่วง B', C: 'ช่วง C', neutral: 'ระหว่างช่วง' };
// ป้ายเสริม "รอ FTD" (ช่วงยังเป็น neutral): สีม่วง ตัวหนังสือชัด — ไม่ซ้ำสี A แดง / B ส้ม / C เขียว
const NOTE_PILL = 'bg-[#5b21b6] text-[#f5f3ff]';
// ชิปรูปแบบสีตามช่วงที่รูปแบบนั้นใช้ (1·4·7 = A · 2·5 = B · 3·6 = C)
const PATTERN_CHIP: Record<'A' | 'B' | 'C', string> = {
  A: 'bg-[#3b1418] border-[#7f1d1d] text-[#fecaca]', B: 'bg-[#3a2a0b] border-[#78350f] text-[#fde68a]', C: 'bg-[#0b2e24] border-[#065f46] text-[#a7f3d0]',
};
const STEP_STYLE: Record<'A' | 'B' | 'C', string> = { A: 'text-[#fca5a5]', B: 'text-[#fcd34d]', C: 'text-[#86efac]' };

function PhaseCard({ data }: { data: Rs7Data }) {
  const p = data.phase!;
  const key = phaseKey(p);
  const info = PHASE_INFO[key];
  const f = p.last_ftd;
  const counts = patternCounts(data.stocks);
  // ป้ายเสริม (รอ FTD) — ไม่มีฟิลด์ใน rs7.json → null → แสดงแบบเดิมทุกจุด
  const note = phaseNote(p);
  const why = (note && phaseNoteWhy(p, data.config)) || phaseWhy(p, data.config);
  const here = phaseHere(p);
  // วันที่ N ของช่วง X = จำนวนวันทำการ SET ตั้งแต่ phase.since ถึงวันของข้อมูล (lib/setHolidays) · ไม่อยู่ช่วง A/B/C ไม่แสดง (ยกเว้นมีป้าย → นับจาก note_since)
  const dayNo = note ? phaseDayNumber(p.note_since ?? null, p.date ?? data.asOf)
    : key === 'neutral' ? null : phaseDayNumber(p.since, p.date ?? data.asOf);
  const ids = [1, 2, 3, 4, 5, 6, 7];
  const hasToday = ids.filter(id => (counts[id]?.total ?? 0) > 0);
  const none = ids.filter(id => (counts[id]?.total ?? 0) === 0);
  return (
    <section className={`${CARD} p-5`} data-testid="rs7-phase" data-phase={key} data-note={note?.code ?? ''}>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <div className="text-[14px] font-semibold text-white/80">ตอนนี้ดัชนีอยู่ช่วง</div>
          <div className="mt-0.5 text-[13px] text-[#e76624]" data-testid="rs7-phase-scope">
            ช่วงดัชนีของ RS-7 · คนละเกณฑ์กับสภาพตลาดหลัก (ช่วง A {PHASE_NAME.A} · B {PHASE_NAME.B} · C {PHASE_NAME.C})
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <span
              className={`rounded-full px-3 py-0.5 text-[14px] font-bold ${note ? NOTE_PILL : PHASE_PILL[key]}`}
              data-testid="rs7-phase-pill" title={note ? `${note.blurb} ${PHASE_NOTE_NOT_MINERVINI}` : undefined}
            >{note ? note.name : PHASE_PILL_TEXT[key]}</span>
            <span className="text-[26px] font-bold text-white">{note ? `${note.name} · ระหว่าง A กับ B` : key === 'neutral' ? info.name : `${info.letter} · ${info.name}`}</span>
          </div>
          {dayNo != null && (
            <div className="mt-0.5 text-[15px] font-semibold text-white" data-testid="rs7-phase-day">
              {note
                ? <>วันที่ {dayNo} ที่{note.name} (เริ่ม {formatShortThaiDate(p.note_since ?? '')})</>
                : <>วันที่ {dayNo} ของช่วง {info.letter} (เริ่ม {formatShortThaiDate(p.since ?? '')})</>}
            </div>
          )}
          {why && <div className="mt-2 text-[16px] leading-relaxed text-white" data-testid="rs7-phase-why">{why}</div>}
          {note ? (
            <div className="mt-1 text-[14px] text-white/80" data-testid="rs7-phase-note">
              {note.blurb} · <span title={PHASE_NOTE_NOT_MINERVINI} className="underline decoration-dotted underline-offset-2">ป้ายของระบบ</span>
            </div>
          ) : (
            <div className="mt-1 text-[14px] text-white/80">{info.sentence} · {phaseCondition(key, data.config)}</div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" data-testid="rs7-facts">
            <Fact k="ห่าง high 52 สัปดาห์" v={fmtPct(p.idx_dd)} tone="dn" h={`high ${fmtPrice(p.idx_high)} · ${thaiDate(p.idx_high_date)}`} />
            <Fact
              k="เหนือจุดต่ำ" v={fmtPct(p.above_low)} tone="up"
              h={`low ${fmtPrice(p.idx_low)} · ${thaiDate(p.idx_low_date)}${p.bars_since_low != null ? ` (${p.bars_since_low} วันก่อน)` : ''}`}
            />
            <Fact k="FTD ล่าสุด" v={f ? formatShortThaiDate(f.date) : 'ยังไม่มี'} h={f ? `วันที่ ${f.rally_day} ของ rally · ${f.bars_ago} วันก่อน` : 'ยังไม่เคยเกิดในช่วงข้อมูล'} />
            <Fact k="อยู่ช่วงนี้ตั้งแต่" v={p.since ? formatShortThaiDate(p.since) : '-'} h={p.date ? `SET ${fmtPrice(p.idx_close)} · ${thaiDate(p.date)}` : ''} />
          </div>
        </div>
        <div>
          <div className="text-[14px] font-semibold text-white/80">ตำแหน่งในรอบตลาด</div>
          <div className="mt-1.5 grid grid-cols-3 gap-2" data-testid="rs7-steps">
            {(['A', 'B', 'C'] as const).map(k => (
              <div
                key={k}
                data-on={key === k}
                className={`rounded-[10px] border px-3 py-2.5 ${key === k ? 'border-white bg-[#1a1e29] ring-2 ring-white/70' : 'border-white/[0.12] bg-[#10131b]'}`}
              >
                <b className={`block text-[15px] ${STEP_STYLE[k]}`}>{PHASE_INFO[k].letter} {PHASE_INFO[k].name}</b>
                <span className="text-[13px] text-white/80">หา {PHASE_INFO[k].look.join(' · ')}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[14px] font-semibold text-white/90" data-testid="rs7-here">▲ {here.text}</div>
          <div className="mt-3 rounded-[10px] border border-[#475569] border-l-4 border-l-[#7dd3fc] bg-[#1e293b] px-3.5 py-3" data-testid="rs7-todo">
            <div className="text-[13px] font-bold text-[#7dd3fc]">ควรทำ</div>
            <div className="mt-0.5 text-[16px] leading-relaxed text-white">{note ? note.doText : info.doText}</div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1" data-testid="rs7-phase-chips">
            {hasToday.map(id => <PatternChip key={id} id={id} count={counts[id].total} />)}
            {hasToday.length === 0 && <span className="text-[14px] text-white/80">วันนี้ยังไม่มีหุ้นติดรูปแบบไหนเลย</span>}
          </div>
          {none.length > 0 && hasToday.length > 0 && (
            <div className="mt-1.5 text-[14px] text-white/75" data-testid="rs7-phase-out">
              รูปแบบที่วันนี้ไม่มี: {none.map(id => <Link key={id} href={patternHref(id)} className="mr-1.5 font-semibold hover:underline">{id}</Link>)}
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 space-y-0.5 text-[14px] text-white/75" data-testid="rs7-phase-notes">
        {phaseNotes(key).map(t => <div key={t}>{t}</div>)}
        <div>
          ขนาดพอร์ต → <Link href="/" className="text-[#7dd3fc] hover:underline" data-testid="rs7-size-link">ไฟสัญญาณหน้า Overview</Link>
        </div>
      </div>
    </section>
  );
}

/** ชิปจำนวนหุ้นของรูปแบบวันนี้ · สีตามช่วงที่รูปแบบนั้นใช้ · กด = ไป Knowledge Base */
function PatternChip({ id, count }: { id: number; count: number }) {
  const ph = patternPhase(id);
  return (
    <Link
      href={patternHref(id)}
      title={`${patternTh(id)} → ดูหน้าตารูปแบบใน Knowledge Base`}
      data-testid={`rs7-phase-chip-${id}`}
      className={`mr-1 inline-flex items-baseline gap-1.5 rounded-lg border px-2.5 py-1 text-[14px] hover:brightness-125 ${ph ? PATTERN_CHIP[ph] : 'border-white/20 bg-white/10 text-white'}`}
    >
      <b className="text-[15px]">{id}</b> {patternTh(id)} <b className="tabular-nums text-white">{count} ตัว</b>
    </Link>
  );
}

function Fact({ k, v, h, tone }: { k: string; v: string; h?: string; tone?: 'up' | 'dn' }) {
  return (
    <div className="rounded-[10px] border border-white/[0.12] bg-[#10131b] px-3 py-2.5">
      <div className="text-[13px] text-white/80">{k}</div>
      <div className={`mt-0.5 text-[22px] font-bold tabular-nums ${tone === 'dn' ? 'text-[#fca5a5]' : tone === 'up' ? 'text-[#86efac]' : 'text-white'}`}>{v}</div>
      {h && <div className="text-[13px] text-white/70">{h}</div>}
    </div>
  );
}

// ── การ์ด 8 ใบ ─────────────────────────────────────────────────────────────
const CARD_NOTE: Record<number, string> = {
  1: 'ช่วง A', 2: 'ช่วง B', 3: 'ช่วง C', 4: 'ดัชนีอ่อน', 5: 'หลัง low', 6: 'เด้งแล้ว', 7: 'ทุกช่วง',
};

function PatternCards({ data, counts, filterId, onFilter }: {
  data: Rs7Data; counts: ReturnType<typeof patternCounts>; filterId: number | null; onFilter: (id: number | null) => void;
}) {
  const total = data.stocks.length;
  const toggle = (id: number) => onFilter(filterId === id ? null : id);
  return (
    <section>
      <div className="flex gap-2 overflow-x-auto pb-2 lg:grid lg:grid-cols-8 lg:overflow-visible" data-testid="rs7-cards">
        <button
          type="button"
          onClick={() => onFilter(null)}
          aria-pressed={filterId == null}
          data-card="all"
          className={`min-w-[132px] lg:min-w-0 shrink-0 text-left rounded-[10px] border px-3 py-2.5 cursor-pointer ${
            filterId == null ? 'bg-[#1a1e29] border-white/30' : 'bg-[#13161e] border-white/[0.07]'
          }`}
        >
          <div className="text-[12px] text-white/70">ทั้งหมด</div>
          <div className="text-[14px] font-bold text-white">ทุกรูปแบบ</div>
          <div className="mt-0.5 text-[22px] font-bold text-white tabular-nums">{total}</div>
          <div className="text-[12px] text-white/75">ตัวที่เข้าอย่างน้อย 1 แบบ</div>
        </button>
        {[1, 2, 3, 4, 5, 6, 7].map(id => {
          const c = counts[id];
          const av = patternAvailability(id, data.phase, data.series, data.config);
          const faded = !av.available && c.total === 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggle(id)}
              aria-pressed={filterId === id}
              data-card={id}
              data-faded={faded}
              className={`min-w-[132px] lg:min-w-0 shrink-0 text-left rounded-[10px] border px-3 py-2.5 cursor-pointer ${
                filterId === id ? 'bg-[#1a1e29] border-white/30' : 'bg-[#13161e] border-white/[0.07]'
              } ${faded ? 'opacity-55' : ''}`}
            >
              <div className="text-[12px] text-white/70">{id} · {CARD_NOTE[id]}</div>
              <div className="text-[14px] font-bold text-white">{patternTh(id)}</div>
              <div className="mt-0.5 text-[22px] font-bold text-white tabular-nums">{faded ? '–' : c.total}</div>
              <div className="text-[12px] text-white/75">{faded ? av.wait : cardBreakdown(id, c)}</div>
            </button>
          );
        })}
      </div>
      <div className="text-[13px] text-white/70">
        การ์ดที่จางคือรูปแบบที่ช่วงดัชนีตอนนี้ยังเกิดไม่ได้ · กดการ์ดเพื่อกรองตาราง · หุ้นตัวเดียวติดได้หลายรูปแบบ
      </div>
    </section>
  );
}

function cardBreakdown(id: number, c: ReturnType<typeof patternCounts>[number]): string {
  if (c.total === 0) return 'ไม่มีตัวเข้า';
  if (id === 7) return [c.pivot ? `pivot ${c.pivot}` : '', c.base ? `base ${c.base}` : ''].filter(Boolean).join(' · ');
  return (['trigger', 'setup', 'watch'] as const)
    .filter(g => c.groups[g] > 0)
    .map(g => `${g} ${c.groups[g]}`)
    .join(' · ');
}

// ── ตาราง ──────────────────────────────────────────────────────────────────
const TH = 'px-2 py-2 text-[12px] font-medium text-white/70 whitespace-nowrap border-b border-white/[0.07]';
const TD = 'px-2 py-2.5 border-b border-white/[0.05] align-top';

function StockTable({ data, rows, filterId, phase, onClear }: {
  data: Rs7Data; rows: Rs7Stock[]; filterId: number | null; phase: PhaseKey; onClear: () => void;
}) {
  const antsWin = cfgNum(data.config, 'ants_win');
  return (
    <section className={`${CARD} p-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-extrabold text-white">
          รายชื่อหุ้น {filterId != null && <span className="text-white/80 font-semibold">· เฉพาะ {filterId} {patternTh(filterId)}</span>}
          <span className="ml-2 text-[13px] font-normal text-white/75" data-testid="rs7-row-count">{rows.length} ตัว</span>
        </h2>
        {filterId != null && (
          <button type="button" onClick={onClear} className="text-[13px] text-[#93c5fd] cursor-pointer hover:underline">ล้างตัวกรอง</button>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="py-8 text-center text-[14px] text-white/75" data-testid="rs7-no-rows">ไม่มีหุ้นเข้ารูปแบบนี้ในสแกนวันนี้</div>
      ) : (
        <div className="mt-2 overflow-x-auto" data-testid="rs7-table-wrap">
          <table className="w-full text-[14px] border-collapse min-w-[1040px]" data-testid="rs7-table">
            <thead>
              <tr className="text-right">
                <th className={`${TH} text-left sticky left-0 z-10 bg-[#13161e]`}>หุ้น</th>
                <th className={`${TH} text-left`}>รูปแบบ · สถานะ</th>
                <th className={TH}>ราคา</th>
                <th className={TH}>RS Rating</th>
                <th className={TH}>ห่าง high</th>
                <th className={TH}>RS line ห่าง high</th>
                <th className={TH}>ฐาน 10 วัน</th>
                <th className={TH}>มด {antsWin ?? 15} วัน</th>
                <th className={TH}>Trend Template</th>
                <th className={`${TH} text-left`}>Stage</th>
                <th className={`${TH} text-left`}>ทำอะไรต่อ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(s => <StockRow key={s.ticker} s={s} data={data} filterId={filterId} phase={phase} />)}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 text-[13px] text-white/70">
        RS Rating / Stage / Trend Template = ค่าเดิมของระบบ (ตัวเดียวกับหน้า SEPA) · RS line = ราคาหุ้น ÷ SET ·
        &quot;มด&quot; = จำนวนวันปิดบวกในช่วงล่าสุด (≥ 12 ดีมาก) · กดชื่อหุ้น → /stock
      </div>
    </section>
  );
}

function StockRow({ s, data, filterId, phase }: { s: Rs7Stock; data: Rs7Data; filterId: number | null; phase: PhaseKey }) {
  const pats: Rs7Pattern[] = filterId == null ? s.patterns : s.patterns.filter(p => p.id === filterId);
  const sorted = [...pats].sort((a, b) => GROUP_RANK[statusGroup(a.status)] - GROUP_RANK[statusGroup(b.status)] || a.id - b.id);
  const stage = s.stage ? STAGE_COLOR[s.stage] : null;
  const ttFull = s.tt != null && s.tt.pass === s.tt.total;
  return (
    <tr data-ticker={s.ticker} className="hover:bg-white/[0.02]">
      <td className={`${TD} sticky left-0 z-10 bg-[#13161e]`}>
        <Link href={`/stock/${encodeURIComponent(s.ticker)}`} className="font-bold text-[#60a5fa] hover:underline">{s.ticker}</Link>
        {s.sector && <div className="text-[12px] text-white/70">{s.sector}</div>}
      </td>
      <td className={TD}>
        {sorted.map(p => (
          <Link
            key={`${p.id}-${p.status}`}
            href={patternHref(p.id)}
            data-chip={statusGroup(p.status)}
            data-testid="rs7-row-chip"
            title={`${patternTh(p.id)} → ดูหน้าตารูปแบบใน Knowledge Base`}
            className={`mr-1 my-0.5 inline-flex items-baseline gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[14px] hover:brightness-125 ${patternPhase(p.id) ? PATTERN_CHIP[patternPhase(p.id) as 'A' | 'B' | 'C'] : 'border-white/20 bg-white/10 text-white'}`}
          >
            <b className="text-[15px]">{p.id}</b> {patternTh(p.id)}
            <span className="font-semibold text-white" title={statusTip(p.status) || undefined} data-status={p.status}>{statusLabel(p.status)}</span>
          </Link>
        ))}
      </td>
      <td className={`${TD} text-right tabular-nums font-semibold text-[#7dd3fc]`}>{fmtPrice(s.close)}</td>
      <td className={`${TD} text-right tabular-nums`}>{s.rs_rating ?? '-'}</td>
      <td className={`${TD} text-right tabular-nums`}>{fmtPct(s.dist_hi)}</td>
      <td className={`${TD} text-right tabular-nums`}>
        {fmtPct(s.rs_gap)}{s.rs_nh && <span className="ml-1 text-[12px] font-bold text-[#7dd3fc]" title="RS line ทำ new high 52 สัปดาห์">NH</span>}
      </td>
      <td className={`${TD} text-right tabular-nums`}>{fmtPct(s.tight10, 1, false)}</td>
      <td className={`${TD} text-right tabular-nums`}>{s.ants15 ?? '-'}</td>
      <td className={`${TD} text-right tabular-nums ${ttFull ? 'text-[#22c55e]' : 'text-white/70'}`}>
        {s.tt ? `${ttFull ? '✓ ' : ''}${s.tt.pass}/${s.tt.total}` : '-'}
      </td>
      <td className={TD}>
        {s.stage ? (
          <span className="inline-block px-2 py-px rounded-md text-[12px] font-bold" style={{ color: stage?.color ?? '#9CA3AF', background: stage?.bg ?? 'rgba(156,163,175,.15)' }}>{s.stage}</span>
        ) : '-'}
      </td>
      <td className={`${TD} text-[13px] text-white/85 min-w-[230px] max-w-[330px]`}>
        {sorted.map(p => (
          <div key={`${p.id}-${p.status}`} className={sorted.length > 1 ? 'mb-1' : ''}>
            {sorted.length > 1 && <b className="text-white/80">{p.id}: </b>}
            {actionSentence(s, p, phase, data.config)}
          </div>
        ))}
      </td>
    </tr>
  );
}

// ── เกณฑ์ที่ใช้ (จาก config{} ในไฟล์) ───────────────────────────────────────
const CONFIG_GROUPS: { title: string; prefixes: string[] }[] = [
  { title: '1 Predictive', prefixes: ['pred_'] },
  { title: '2 Coincident', prefixes: ['coin_'] },
  { title: '3 Confirming', prefixes: ['conf_'] },
  { title: '4 Sore thumbs', prefixes: ['sore_'] },
  { title: '5 Fast rebound', prefixes: ['fast_'] },
  { title: '6 Lead and rest', prefixes: ['rest_'] },
  { title: '7 Failure reset', prefixes: ['piv_', 'base_'] },
];

const fmtVal = (v: unknown): string => (Array.isArray(v) ? v.join('–') : String(v));

function Criteria({ data, ftd }: { data: Rs7Data; ftd: FtdRule }) {
  const c = data.config;
  const bo = cfgPair(c, 'phase_b_bsl');
  const groups = CONFIG_GROUPS.map(g => ({
    ...g, items: Object.entries(c).filter(([k]) => g.prefixes.some(p => k.startsWith(p))),
  })).filter(g => g.items.length);
  return (
    <section className={`${CARD} p-4`} data-testid="rs7-criteria">
      <h2 className="text-[15px] font-extrabold text-white">เกณฑ์ที่ใช้ <span className="text-[13px] font-normal text-white/75">(ยังไม่ backtest · ปรับได้จากไฟล์ตั้งค่าที่เดียว)</span></h2>
      <ul className="mt-2 space-y-1.5 text-[13px] text-white/80 list-disc pl-5">
        <li><b className="text-white/85">ปรับฐาน</b> ดัชนีลงจาก high ≥ {fmtCfgPct(cfgNum(c, 'corr_th'))} · ช่วง A ใกล้ low ≤ {fmtCfgPct(cfgNum(c, 'near_low'))}</li>
        <li>
          <b className="text-white/85">FTD</b> ใช้เกณฑ์เดิมของระบบ (≥ {ftd.minGainPct}% วันที่ {ftd.startDay}–{ftd.endDay} ของการเด้ง)
          ไม่มี FTD ชุดที่สอง{bo ? ` · ช่วง B = ${bo[0]}–${bo[1]} วันหลัง low` : ''}
        </li>
        <li><b className="text-white/85">เบรก</b> ปิดเหนือ pivot {cfgNum(c, 'pivot_win') ?? '?'} วัน + วอลุ่ม ≥ {cfgNum(c, 'vol_mult') ?? '?'} × เฉลี่ย {cfgNum(c, 'vol_avg_win') ?? '?'} วัน</li>
        <li>
          <b className="text-white/85">หุ้นที่สแกน</b> ราคา ≥ {cfgNum(c, 'min_price') ?? '?'} บาท · มูลค่าเฉลี่ย {cfgNum(c, 'vol_avg_win') ?? '?'} วัน ≥ {cfgNum(c, 'min_adtv_mb') ?? '?'} ลบ. · ประวัติ ≥ {cfgNum(c, 'min_bars') ?? '?'} วัน
        </li>
        <li><b className="text-white/85">Trend Template</b> + RS Rating ≥ {cfgNum(c, 'rs_rating_min') ?? '?'} ตามหน้า SEPA · RS line = ราคาหุ้น ÷ SET</li>
      </ul>
      <details className="mt-3 text-[13px] text-white/80">
        <summary className="cursor-pointer text-[#93c5fd]">ดูตัวเลขรายรูปแบบทั้งหมด (จาก config ในไฟล์ rs7.json)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {groups.map(g => (
            <div key={g.title}>
              <div className="font-semibold text-white/80">{g.title}</div>
              <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                {g.items.map(([k, v]) => <span key={k} className="tabular-nums"><span className="text-white/70">{k}</span> {fmtVal(v)}</span>)}
              </div>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}

function StatusMeaning() {
  return (
    <section className={`${CARD} p-4`} data-testid="rs7-status-meaning">
      <h2 className="text-[15px] font-extrabold text-white">ความหมายสถานะ <span className="text-[13px] font-normal text-white/75">{STATUS_NOT_MINERVINI}</span></h2>
      <ul className="mt-2 space-y-2 text-[14px] text-white/80">
        {STATUS_ORDER.map(s => (
          <li key={s} className="flex items-start gap-2">
            <span className={`shrink-0 inline-block px-2 py-px rounded-md border text-[13px] font-bold ${isBuyStatus(s) ? 'bg-[#14352a] text-[#86efac] border-[#166534]' : 'bg-[#1e293b] text-[#cbd5e1] border-white/15'}`}>{statusLabel(s)}</span>
            <span>{STATUS_INFO[s].meaning}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
