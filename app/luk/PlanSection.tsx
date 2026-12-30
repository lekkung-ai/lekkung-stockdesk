'use client';

// ข้อ 4 ของ /luk: คำตัดสิน + กราฟ + เกณฑ์ + คำนวณไม้ ของหุ้นที่เลือก
// Sizer มี key={symbol} → เปลี่ยนหุ้นแล้วราคาเข้า/stop กลับเป็นค่าตั้งต้นของตัวใหม่ (พอร์ตจำใน localStorage)
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CHECK_TEXT, DEFAULT_PORT, NONE, buildChecks, fmtInt, fmtNum, groupTh, parseInput, sampleNote, sizePosition, stopLimit, tickDown, verdict,
  type CheckStatus, type LukBar, type LukEarnings, type LukStock, type LukStrategyConfig, type VerdictKey,
} from '@/lib/luk';
import { readStore, writeStore } from '@/lib/safeStorage';
import { BAD, CARD, FOCUS, GOOD, H2, LINK, MUTED, PRICE, SOFT, WARN, stockHref, thaiDate } from './ui';

const VERDICT_COLOR: Record<VerdictKey, string> = {
  watch: GOOD, incomplete: WARN, unordered: WARN, trap: WARN, extended: WARN, below_ema50: SOFT, below_ema_long: SOFT, lagging: SOFT, no_history: SOFT,
};
const CHECK_COLOR: Record<CheckStatus, string> = { pass: GOOD, fail: BAD, warn: WARN, none: MUTED, manual: WARN };

export default function PlanSection({ stock: s, config: c, asOf, earnings }: {
  stock: LukStock; config: LukStrategyConfig; asOf: string; earnings: LukEarnings | null;
}) {
  const v = verdict(s, c);
  return (
    <section className="space-y-4" data-testid="luk-plan" data-symbol={s.symbol} data-verdict={v.key}>
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h2 className={H2}>4. แผนของ <Link href={stockHref(s.symbol)} className={`${LINK} ${FOCUS}`}>{s.symbol}</Link></h2>
        <div className={SOFT}>
          ปิด <b className={`tabular-nums ${PRICE}`}>{fmtNum(s.close)}</b> · {groupTh(s.subsector)} · ADR {s.adr_pct == null ? NONE : `${fmtNum(s.adr_pct)}%`} · RS Rating {s.rs_rating ?? NONE} (ดูประกอบ ไม่ใช่เกณฑ์)
        </div>
      </div>
      <div className="rounded-xl bg-[#1d2636] px-5 py-4 md:px-6" aria-live="polite" data-testid="luk-verdict">
        <div className={`text-[20px] font-bold ${VERDICT_COLOR[v.key]}`}>{v.text}</div>
        <div>{v.reason}</div>
      </div>
      <div className="flex flex-wrap items-stretch gap-4">
        <figure className={`${CARD} m-0 min-w-0 flex-[999_1_100%] px-4 py-4 md:px-5 lg:flex-[999_1_600px]`}>
          <Chart symbol={s.symbol} bars={s.chart} />
          <figcaption className={`mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[14px] ${SOFT}`}>
            <span><b className="text-[#7cb8f7]">EMA9</b> {fmtNum(s.ema9)}</span>
            <span><b className="text-[#f9b64a]">EMA21</b> {fmtNum(s.ema21)}</span>
            <span><b className="text-[#c79bf2]">EMA50</b> {fmtNum(s.ema50)}</span>
            <span>EMA{c.ema_long} {fmtNum(s.ema150)}</span>
            <span>{s.chart.length} วันทำการล่าสุด</span>
          </figcaption>
        </figure>
        <div className={`${CARD} min-w-0 flex-[1_1_280px] px-5 py-4 md:flex-[1_1_360px]`} data-testid="luk-checks">
          <h3 className="mb-1.5 text-[17px] font-bold">เข้าเกณฑ์แค่ไหน</h3>
          {buildChecks(s, c).map(x => (
            <CheckRow key={x.key} id={x.key} label={x.label} detail={x.detail}><b className={CHECK_COLOR[x.status]}>{CHECK_TEXT[x.status]}</b></CheckRow>
          ))}
          <CheckRow
            id="earnings"
            label="วันประกาศงบ"
            detail={earnings ? `${earnings.predicted ? 'คาดจากปีก่อน ราว ' : ''}${thaiDate(earnings.date)} · นับจากวันที่ข้อมูล ${thaiDate(asOf)}` : null}
          >
            <b className={earnings ? '' : MUTED}>{earnings ? `อีก ${earnings.days} วัน` : 'ไม่มีข้อมูล'}</b>
          </CheckRow>
        </div>
      </div>
      <Sizer key={s.symbol} stock={s} config={c} />
    </section>
  );
}

function CheckRow({ id, label, detail, children }: { id: string; label: string; detail: string | null; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#252b38] py-2" data-check={id}>
      <span>{label}{detail && <span className={`block text-[13px] ${MUTED}`}>{detail}</span>}</span>
      <span className="whitespace-nowrap">{children}</span>
    </div>
  );
}

// ── กราฟแท่งเทียน + EMA9/21/50 ──────────────────────────────────────────────
const W = 700, H = 400, PAD = 12;
const EMAS = [['ema50', '#c79bf2', 2.5], ['ema21', '#f9b64a', 2], ['ema9', '#7cb8f7', 2]] as const;

function Chart({ symbol, bars }: { symbol: string; bars: LukBar[] }) {
  const values = bars.flatMap(b => [b.high, b.low, b.close, b.ema9, b.ema21, b.ema50]).filter((x): x is number => x != null);
  if (!values.length) return <div className={`py-16 text-center ${MUTED}`}>ไม่มีข้อมูลกราฟ</div>;
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const step = (W - 2 * PAD) / bars.length;
  const x = (i: number) => +(PAD + step * (i + 0.5)).toFixed(1);
  const y = (p: number) => +(hi === lo ? H / 2 : PAD + ((hi - p) / (hi - lo)) * (H - 2 * PAD)).toFixed(1);
  const half = +(step * 0.31).toFixed(1);
  const line = (k: 'ema9' | 'ema21' | 'ema50') =>
    bars.map((b, i) => (b[k] == null ? '' : `${i > 0 && bars[i - 1][k] != null ? 'L' : 'M'}${x(i)} ${y(b[k])}`)).join('');
  const last = bars[bars.length - 1];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" data-testid="luk-chart"
      aria-label={`กราฟแท่งเทียนรายวัน ${symbol} ${bars.length} วันทำการล่าสุด พร้อม EMA9 EMA21 และ EMA50 · ปิดล่าสุด ${fmtNum(last.close)} · สูงสุด ${fmtNum(hi)} ต่ำสุด ${fmtNum(lo)}`}
    >
      {bars.map((b, i) => {
        if (b.high == null || b.low == null || b.close == null) return null;
        const open = b.open ?? b.close;
        const color = b.close >= open ? '#6fd49a' : '#f2a07b';
        const top = y(Math.max(open, b.close));
        return (
          <g key={b.date}>
            <path d={`M${x(i)} ${y(b.high)}V${y(b.low)}`} stroke={color} strokeWidth="1.5" />
            <rect x={x(i) - half} y={top} width={half * 2} height={Math.max(1.5, y(Math.min(open, b.close)) - top)} fill={color} />
          </g>
        );
      })}
      {EMAS.map(([k, color, w]) => <path key={k} d={line(k)} fill="none" stroke={color} strokeWidth={w} strokeLinejoin="round" />)}
    </svg>
  );
}

// ── คำนวณไม้ ────────────────────────────────────────────────────────────────
const PORT_KEY = 'luk-port';
const noSubscribe = () => () => {};
/** พอร์ตที่จำไว้ (ค่าเสีย → null) · ตอน server / hydrate = null จึงไม่เกิด hydration error */
const savedPort = (): string | null => {
  const v = readStore(PORT_KEY);
  const n = v == null ? null : parseInput(v);
  return n != null && n > 0 ? v : null;
};

function Sizer({ stock: s, config: c }: { stock: LukStock; config: LukStrategyConfig }) {
  const saved = useSyncExternalStore(noSubscribe, savedPort, () => null);
  const [typedPort, setTypedPort] = useState<string | null>(null);
  const below = s.low == null ? null : tickDown(s.low, c.tick_table);
  const [entry, setEntry] = useState(s.close == null ? '' : s.close.toFixed(2));
  const [stop, setStop] = useState(below == null ? '' : below.toFixed(2));
  const port = typedPort ?? saved ?? DEFAULT_PORT;
  const setPort = (v: string) => {
    setTypedPort(v);
    const n = parseInput(v);
    if (n != null && n > 0) writeStore(PORT_KEY, v);
  };
  const r = sizePosition({ port, entry, stop }, s.adr_pct, c);
  const k = r.calc;
  const limit = stopLimit(s.adr_pct, c);
  const sample = sampleNote(verdict(s, c).key, r); // จำนวนหุ้น/ขนาดไม้/ขาดทุน เป็นแค่ตัวอย่าง
  const dim = sample != null;
  return (
    <div className={`${CARD} flex flex-wrap gap-x-10 gap-y-5 px-5 py-5 md:px-6`} data-testid="luk-sizer">
      <div className="min-w-0 flex-[1_1_280px] md:flex-[1_1_420px]">
        <h3 className="text-[17px] font-bold">คำนวณไม้</h3>
        <div className={`mb-3 ${SOFT}`}>ใส่ราคาที่เห็นจริงจากกราฟ 5 นาที ค่าตั้งต้นคือราคาปิด และ stop ต่ำกว่า low ล่าสุด 1 ช่อง</div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(120px,1fr))]">
          <Field label="พอร์ต (บาท)" name="port" value={port} onChange={setPort} />
          <Field label="ราคาเข้า" name="entry" value={entry} onChange={setEntry} />
          <Field label="Stop" name="stop" value={stop} onChange={setStop} />
        </div>
        <div className={`mt-3.5 font-semibold ${r.ok ? GOOD : BAD}`} role="status" data-testid="luk-size-msg">
          {r.messages.map(m => <div key={m}>{m}</div>)}
        </div>
      </div>
      <div className="grid min-w-0 flex-[1_1_280px] grid-cols-2 content-center gap-x-6 gap-y-3.5 md:flex-[1_1_420px]">
        <Out
          id="dist" label="ระยะ stop" value={k ? `${fmtNum(k.stopPct)}% · ${fmtInt(k.ticks)} ช่อง` : NONE}
          sub={`${limit == null ? 'ไม่มีค่า ADR' : limit.by === 'adr' ? `ไม่เกิน ${c.max_stop_adr} ADR = ${fmtNum(limit.pct)}%` : `ไม่เกิน ${c.max_stop_pct}% (แคบกว่า ${c.max_stop_adr} ADR)`} · อย่างน้อย ${c.min_stop_ticks} ช่อง`}
        />
        <Out id="shares" label="จำนวนหุ้น" value={k ? fmtInt(k.shares) : NONE} sub={sample ?? 'ปัดลงทีละ 100 หุ้น'} dim={dim} />
        <Out id="size" label="ขนาดไม้" value={k ? `${fmtNum(k.sizePct, 1)}% ของพอร์ต` : NONE} sub={`เพดาน ${c.max_position_pct}% ของพอร์ต`} dim={dim} />
        <Out id="loss" label="ถ้าโดน stop เสีย" value={k ? `${fmtInt(k.loss)} บาท` : NONE} sub={`ไม่เกิน ${c.risk_pct}% รวมต้นทุนแล้ว ยังไม่รวม gap`} dim={dim} />
      </div>
    </div>
  );
}

function Field({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={`block text-[14px] ${SOFT}`}>
      {label}
      <input
        type="text" inputMode="decimal" autoComplete="off" name={name} value={value} onChange={e => onChange(e.target.value)}
        className={`mt-1 block min-h-[44px] w-full rounded-lg border border-[#5b6678] bg-[#0f131b] px-3 py-1.5 text-[17px] font-semibold tabular-nums text-[#e8eaed] ${FOCUS}`}
      />
    </label>
  );
}

function Out({ id, label, value, sub, dim = false }: { id: string; label: string; value: string; sub: string; dim?: boolean }) {
  return (
    <div className="min-w-0" data-out={id} data-dim={dim || undefined}>
      <div className={`text-[14px] ${MUTED}`}>{label}</div>
      <div className={`break-words text-[18px] tabular-nums md:text-[20px] ${dim ? `font-medium ${MUTED}` : 'font-bold'}`}>{value}</div>
      <div className={`text-[13px] ${MUTED}`}>{sub}</div>
    </div>
  );
}
