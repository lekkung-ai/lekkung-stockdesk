'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import BreadthLineChart, { type BreadthSeriesSpec, type MaRow } from '@/components/breadth/BreadthLineChart';
import NetBarChart from '@/components/breadth/NetBarChart';
import SetIndexChart from '@/components/breadth/SetIndexChart';
import { CHART_H } from '@/components/breadth/chartBase';
import FullWidthPage from '@/components/FullWidthPage';
import type { BreadthRow, MarketStage, SetIndexBar, TradableHistory, breadthConfig } from '@/lib/breadthData';
import {
  breadthSentence, changeOver, countOf, netHighLow, overHalf, parseStageRule, rangeOptions, sharePct, upDownRows,
  CHANGE_DAYS, HALF, type Share, type TradableView,
} from '@/lib/breadthView';
import { formatThaiDay } from '@/lib/sectorFlow';
import { formatShortThaiDate, formatThaiDate } from '@/lib/utils';

const CARD = 'min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e] p-4 md:p-5';
const H2 = 'text-[17px] font-bold text-white';
const SUB = 'text-[15px] leading-relaxed text-white/65';
const UP = 'text-emerald-400', DOWN = 'text-rose-400';
const LIGHT = { red: ['แดง', 'bg-[#e5484d]'], yellow: ['เหลือง', 'bg-[#e9b93a]'], green: ['เขียว', 'bg-[#00a888]'] } as const;

const SERIES: (BreadthSeriesSpec & { term: string })[] = [
  { key: 'pct_above_ma10', label: 'MA10', color: '#34d399', term: 'ระยะสั้น' },
  { key: 'pct_above_ma20', label: 'MA20', color: '#F9C942', term: 'ระยะสั้น' },
  { key: 'pct_above_ma50', label: 'MA50', color: '#4f9cf9', term: 'ระยะกลาง' },
  { key: 'pct_above_ma200', label: 'MA200', color: '#c77dff', term: 'ระยะยาว' },
];

const signed = (v: number) => { const s = Math.abs(v).toFixed(1); return s === '0.0' ? s : `${v > 0 ? '+' : '−'}${s}`; };
const tone = (v: number | null) => (v == null ? 'text-white/70' : overHalf(v) ? UP : DOWN);

function Bar({ pct }: { pct: number | null }) {
  return (
    <div className="relative h-2.5 rounded-full bg-white/[0.08]" aria-hidden>
      {pct != null && <div className={`h-full rounded-full ${overHalf(pct) ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />}
      <div className="absolute -inset-y-1 w-0.5 bg-white/80" style={{ left: `${HALF}%` }} />
    </div>
  );
}

interface Props {
  generatedAt: string | null;
  rows: BreadthRow[];
  history?: TradableHistory | null; // breadth_tradable ใน breadth.json · ไม่มี = ไม่มีปุ่มสลับและไม่มีกราฟหุ้นขึ้นลบลง
  bars: SetIndexBar[];
  stage: MarketStage | null;
  config: typeof breadthConfig;
  light: { color: keyof typeof LIGHT; nPass: number | null; nAll: number; size: string | null } | null;
  lastFtd: string | null;
  tradable: TradableView | null;
}

export default function BreadthClient({ generatedAt, rows, history = null, bars, stage, config, light, lastFtd, tradable }: Props) {
  const ranges = rangeOptions(rows.length);
  const [range, setRange] = useState(ranges.at(-1) ?? rows.length);
  const [on, setOn] = useState<string[]>(['pct_above_ma50', 'pct_above_ma200']);
  const [set, setSet] = useState<'liquid' | 'all'>(history ? 'liquid' : 'all');
  const [helpOpen, setHelpOpen] = useState(false);

  const last = rows.at(-1) ?? null;
  const shownRows = useMemo(() => rows.slice(-range), [rows, range]);
  const shownBars = useMemo(() => bars.slice(-range), [bars, range]);
  const maRows = useMemo<MaRow[]>(() => (history && set === 'liquid' ? history.rows.slice(-range) : shownRows), [history, set, range, shownRows]);
  const upDown = useMemo(() => (history ? upDownRows(history.rows.slice(-range), set) : []), [history, set, range]);
  const net = useMemo(() => netHighLow(shownRows), [shownRows]);
  const series = useMemo(() => SERIES.filter(s => on.includes(s.key)), [on]);
  const high = countOf(last?.pct_new_52wh, last?.denom_52w), low = countOf(last?.pct_new_52wl, last?.denom_52w);
  const rule = parseStageRule(stage?.rule);
  const today = history?.rows.at(-1);
  const setName = history && set === 'liquid' ? `ซื้อขาย ≥ ${history.minMb} ลบ./วัน` : 'ทุกหุ้น';
  const base = changeOver(rows, 'pct_above_ma50')?.from;

  return (
    <FullWidthPage className="space-y-4">
      <header className="space-y-2">
        <h1 className="text-[23px] font-extrabold tracking-tight text-white">Market Breadth</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-[15px] text-white/65" data-testid="breadth-asof">ข้อมูล ณ {generatedAt ? formatThaiDate(generatedAt) : '—'}</p>
          <p className="text-[16px] text-white/85" data-testid="breadth-light">
            {light ? (
              <><span className={`mr-2 inline-block h-3 w-3 rounded-full ${LIGHT[light.color][1]}`} />ตลาด{LIGHT[light.color][0]}{light.nPass != null && ` ${light.nPass}/${light.nAll}`}{light.size && <> · ใช้เงิน <b className="text-white">{light.size}</b></>}</>
            ) : 'ยังไม่มีข้อมูลไฟตลาด'}
          </p>
        </div>
        <p className="text-[17px] font-semibold leading-relaxed text-white" data-testid="breadth-sentence">{breadthSentence(last) ?? 'ข้อมูลยังไม่ครบพอสรุป'}</p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 md:gap-4" aria-label="สัดส่วนหุ้นเหนือเส้นค่าเฉลี่ย">
        {SERIES.map(s => {
          const v = last?.[s.key] ?? null, ch = changeOver(rows, s.key);
          return (
            <div key={s.key} className={CARD} data-testid={`card-${s.label}`}>
              <p className="text-[15px] text-white/70"><b className="text-white">เหนือ {s.label}</b> · {s.term}</p>
              <p className={`my-1.5 text-[30px] font-extrabold leading-tight tabular-nums ${tone(v)}`}>{v == null ? '—' : `${v.toFixed(1)}%`}</p>
              <Bar pct={v} />
              <p className="mt-2.5 text-[14px] text-white/65">{CHANGE_DAYS} วันทำการ <b className={`tabular-nums ${ch == null ? '' : ch.diff >= 0 ? UP : DOWN}`} data-testid="card-change">{ch ? signed(ch.diff) : '—'}</b> จุด %</p>
            </div>
          );
        })}
      </section>
      <p className="text-[14px] text-white/60">
        {last?.denom_ma50 != null && `คิดจากหุ้นที่มีราคาวันนี้ ${last.denom_ma50.toLocaleString('en-US')} ตัว · `}สีเขียว = ตั้งแต่ {HALF}% · ขีดขาว = {HALF}%{base && ` · เทียบ ${formatShortThaiDate(base)}`}
      </p>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <section className={CARD} data-testid="card-tradable">
          <h2 className={H2}>หุ้นที่ซื้อขายได้จริง เทียบทุกหุ้น</h2>
          {tradable ? (
            <>
              <div className="mt-3 space-y-4">
                {([['EMA50', tradable.ema50], ['EMA200', tradable.ema200]] as const).map(([name, r]) => (
                  <div key={name} data-testid={`tradable-${name}`}>
                    <p className="text-[16px] font-semibold text-white">เหนือ {name}</p>
                    <ShareRow label="ทุกหุ้น" s={r.all} />
                    <ShareRow label={`ซื้อขาย ≥ ${tradable.minMb} ลบ./วัน`} s={r.liquid} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-white/60">ใช้เส้น <b className="text-white/80">EMA จาก Market Stage</b> ไม่รวมกองทุน/REIT ตัวเลขจึงไม่เท่าการ์ด MA ด้านบน</p>
            </>
          ) : <p className={`${SUB} mt-2`}>ยังไม่มีข้อมูล Market Stage</p>}
        </section>

        <section className={CARD} data-testid="card-hl">
          <h2 className={H2}>High / Low 52 สัปดาห์</h2>
          <p className="mb-2 mt-1 text-[16px] text-white/80">
            ทำ High <b className={`text-[24px] tabular-nums ${UP}`}>{high ?? '—'}</b> ตัว · Low <b className={`text-[24px] tabular-nums ${DOWN}`}>{low ?? '—'}</b> ตัว
          </p>
          {net.length > 0 && <NetBarChart rows={net} upLabel="High" downLabel="Low" height="h-[190px]" testId="chart-hl" />}
          <p className="mt-2 text-[14px] text-white/60">แท่ง = High ลบ Low ต่อวัน (จำนวนตัว) · เหนือศูนย์ = ทำ High มากกว่า</p>
        </section>

        <section className={CARD} data-testid="card-dd">
          <h2 className={H2}>แรงขาย</h2>
          <p className="mt-1 text-[16px] text-white/80">วันขายหนัก (DD) <b className="text-[24px] tabular-nums text-white">{stage?.dd_count_25d ?? '—'}</b> วัน จาก 25 วัน</p>
          <p className="mt-2 text-[16px] text-white/80">วันยืนยันการกลับตัว (FTD) ล่าสุด <b className="whitespace-nowrap text-white" data-testid="last-ftd">{lastFtd ? formatThaiDay(lastFtd) : '—'}</b></p>
          {stage && (
            <p className="mt-3 text-[14px] leading-relaxed text-white/60" data-testid="stage-note">
              ป้ายของระบบตอนนี้: <b className="text-white/80">{stage.stage}</b><br />
              {rule ? `Uptrend = DD ไม่ถึง ${rule.pressureDd} วันและหุ้นเหนือ MA50 ตั้งแต่ ${rule.pressureMa50}%` : stage.rule} · ไม่ได้แปลว่าดัชนีเป็นขาขึ้น
            </p>
          )}
        </section>
      </div>

      <section className={CARD} data-testid="breadth-charts">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className={H2}>ดัชนีกับหุ้นส่วนใหญ่ไปทางเดียวกันไหม</h2>
            <p className="text-[14px] text-white/60">{history ? 'สามกราฟ' : 'สองกราฟ'}ใช้วันเดียวกัน อ่านขึ้นลงเทียบกันได้</p>
          </div>
          {ranges.length > 0 && (
            <div className="flex items-center gap-1" role="group" aria-label="ช่วงเวลา (วันทำการ)">
              {ranges.map(d => (
                <button key={d} type="button" onClick={() => setRange(d)} aria-pressed={range === d}
                  className={`min-h-11 min-w-12 rounded-lg px-3 text-[15px] font-semibold ${range === d ? 'bg-[#338ced] text-white' : 'bg-white/[0.05] text-white/70 hover:text-white'}`}>{d}</button>
              ))}
              <span className="ml-1 text-[14px] text-white/65">วันทำการ</span>
            </div>
          )}
        </div>
        <h3 className="mb-1 text-[16px] font-semibold text-white">ดัชนี SET <span className="text-[14px] font-normal text-white/65">· ลูกศรแดง DD = วันขายหนัก · ลูกศรเขียว FTD = วันยืนยันการกลับตัว</span></h3>
        <SetIndexChart bars={shownBars} />
        {history && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/[0.07] pt-4">
            <span className="text-[15px] text-white/70">สองกราฟด้านล่างนับจาก</span>
            <div className="flex rounded-xl border border-white/[0.1] bg-white/[0.04] p-1" role="group" aria-label="ชุดหุ้น">
              {([['all', 'ทุกหุ้น'], ['liquid', `ซื้อขาย ≥ ${history.minMb} ลบ./วัน`]] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setSet(k)} aria-pressed={set === k} data-testid={`set-${k}`}
                  className={`min-h-11 rounded-lg px-3 text-[15px] font-semibold sm:px-4 ${set === k ? 'bg-[#338ced] text-white' : 'text-white/70 hover:text-white'}`}>{label}</button>
              ))}
            </div>
            {set === 'liquid' && today?.n != null && <span className="text-[14px] text-white/65">วันล่าสุด {today.n.toLocaleString('en-US')} ตัว</span>}
          </div>
        )}
        <div className="mb-1 mt-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[16px] font-semibold text-white">% หุ้นเหนือเส้นค่าเฉลี่ย <span className="text-[14px] font-normal text-white/65">· เส้นประ = {HALF}%</span></h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="เลือกเส้น">
            {SERIES.map(s => {
              const active = on.includes(s.key);
              return (
                <button key={s.key} type="button" aria-pressed={active} onClick={() => setOn(v => (active ? v.filter(k => k !== s.key) : [...v, s.key]))}
                  className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-[15px] font-semibold ${active ? 'border-white/25 bg-white/[0.08] text-white' : 'border-white/[0.08] text-white/60'}`}>
                  <span className="h-3 w-3 rounded-full border" style={{ borderColor: s.color, background: active ? s.color : 'transparent' }} />{s.label}
                </button>
              );
            })}
          </div>
        </div>
        <BreadthLineChart rows={maRows} series={series} />
        {history && (
          <div data-testid="updown">
            <h3 className="mt-4 text-[16px] font-semibold text-white">หุ้นขึ้นลบหุ้นลงรายวัน <span className="text-[14px] font-normal text-white/65">· {setName}</span></h3>
            <p className="mb-1 text-[15px] tabular-nums text-white/75" data-testid="updown-today">
              วันล่าสุด: ขึ้น <b className={UP}>{today?.[set]?.up ?? '—'}</b> · ลง <b className={DOWN}>{today?.[set]?.down ?? '—'}</b> · เท่าเดิม <b className="text-white">{today?.[set]?.flat ?? '—'}</b>
            </p>
            <NetBarChart rows={upDown} upLabel="ขึ้น" downLabel="ลง" flatLabel="เท่าเดิม" height={CHART_H} testId="chart-updown" />
          </div>
        )}
      </section>

      <section className={CARD}>
        <button type="button" onClick={() => setHelpOpen(o => !o)} aria-expanded={helpOpen} aria-controls="breadth-help" className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[17px] font-bold text-white" data-testid="breadth-help-toggle">
          วิธีอ่านหน้านี้และเกณฑ์ที่ใช้ <span className="text-[16px] text-white/65" aria-hidden>{helpOpen ? '▴' : '▾'}</span>
        </button>
        <div id="breadth-help" hidden={!helpOpen} className="grid grid-cols-1 gap-x-8 gap-y-5 pt-3 text-[16px] leading-relaxed text-white/80 lg:grid-cols-2">
          <Help title="% หุ้นเหนือเส้นค่าเฉลี่ย">
            <li>นับหุ้นทุกตัวเท่ากัน{last?.denom_52w ? ` (วันล่าสุด ${last.denom_52w.toLocaleString('en-US')} ตัว)` : ''} ไม่ถ่วงขนาด จึงบอกว่าหุ้นส่วนใหญ่ไปทางไหน ต่างจากดัชนีที่หุ้นใหญ่มีน้ำหนักมาก</li>
            <li>MA10 และ MA20 = ระยะสั้น · MA50 = ระยะกลาง · MA200 = ระยะยาว</li>
            <li>ดัชนีขึ้นแต่ % หุ้นเหนือเส้นลดลง = มีหุ้นใหญ่ไม่กี่ตัวพาขึ้น</li>
            {history && (
              <>
                <li>หุ้นขึ้นมากกว่าหุ้นลงแต่ดัชนีลง = หุ้นใหญ่กดดัชนี · หุ้นลงมากกว่าแต่ดัชนีขึ้น = หุ้นใหญ่ดันดัชนี</li>
                <li>ชุด &quot;ซื้อขาย ≥ {history.minMb} ลบ./วัน&quot; วัดสภาพคล่อง ณ วันนั้น จำนวนหุ้นในชุดจึงเปลี่ยนทุกวัน ไม่รวมกองทุน/REIT</li>
              </>
            )}
          </Help>
          <Help title="High / Low 52 สัปดาห์">
            <li>จำนวนหุ้นที่ทำจุดสูงสุดหรือต่ำสุดใหม่ในรอบ {config.new_high_low_window} วันทำการ</li>
            <li>แท่งแดงต่อเนื่อง = หุ้นที่ทำ Low ใหม่มีมากกว่าหุ้นที่ทำ High</li>
          </Help>
          <Help title="DD และ FTD">
            <li>DD (Distribution Day) = SET ปิดลบตั้งแต่ {config.dd_min_decline_pct}% และวอลุ่มมากกว่าวันก่อน</li>
            <li>FTD (Follow-Through Day) = วันที่ {config.ftd_window_start_day}–{config.ftd_window_end_day} ของการเด้ง SET ปิดบวกตั้งแต่ {config.ftd_min_gain_pct}% และวอลุ่มมากกว่าวันก่อน</li>
            <li>ย่อจากแนวคิดของ O&apos;Neil ไม่ใช่สูตรทางการของ IBD</li>
          </Help>
          <Help title="ป้ายของระบบ (DD นับใน 25 วันทำการ)">
            {rule ? (
              <>
                <li>Uptrend = DD ไม่ถึง {rule.pressureDd} วัน และหุ้นเหนือ MA50 ตั้งแต่ {rule.pressureMa50}%</li>
                <li>Under Pressure = DD ตั้งแต่ {rule.pressureDd} วัน หรือหุ้นเหนือ MA50 ต่ำกว่า {rule.pressureMa50}%</li>
                <li>Correction = DD ตั้งแต่ {rule.correctionDd} วัน</li>
              </>
            ) : <li>{stage?.rule || '—'}</li>}
            <li>ป้ายนี้เป็น 1 ใน 3 ข้อของไฟตลาด ขนาดเงินที่ใช้ให้ดูจาก<Link href="/" className="text-[#7dd3fc] hover:underline">ไฟตลาดในหน้าแรก</Link></li>
          </Help>
        </div>
      </section>
    </FullWidthPage>
  );
}

function ShareRow({ label, s }: { label: string; s: Share }) {
  const pct = sharePct(s);
  return (
    <div className="mt-2">
      <p className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[15px] text-white/75">
        <span>{label}</span>
        <span className="tabular-nums"><b className={`text-[17px] ${tone(pct)}`}>{pct == null ? '—' : `${pct.toFixed(1)}%`}</b> <span className="text-[14px] text-white/65">({s.above}/{s.total} ตัว)</span></span>
      </p>
      <Bar pct={pct} />
    </div>
  );
}

function Help({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-1.5 text-[17px] font-bold text-white">{title}</h3>
      <ul className="list-disc space-y-1.5 pl-5">{children}</ul>
    </div>
  );
}
