// Report Card แยกตามไฟสัญญาณตลาด 0–3 (ขั้น 3) — ส่วนแสดงผลของ /report-card (A) และ /report-card/<สแกน> (B)
// แสดงอย่างเดียว ไม่กรองหุ้น · ไม่มีกราฟ · ตัวเลข/ข้อความทั้งหมดมาจาก lib/reportCardLight (ไฟล์จริง)
// เดสก์ท็อป = ตาราง · มือถือ (< md) = การ์ดต่อไฟ 2 คอลัมน์ (D+10 | D+20) / การ์ดต่อกลยุทธ์
import type { ReactNode } from 'react';
import { TS, READABLE } from '@/lib/typeScale';
import { isSmallCell, RC_SMALL_DAYS, RC_SMALL_N } from '@/lib/reportCardMeta';
import { fmtShortDate, SCAN_LABELS, SCAN_ORDER } from '@/lib/reportCard';
import { isLongHistory } from '@/lib/reportCardPeriods';
import {
  HORIZON_LABEL, LIGHT_DOT, LIGHT_KEYS, LIGHT_NAME, LIGHT_NEG, LIGHT_POS, LIGHT_TABLE_NOTE, SEPA_SCORE_NOTE,
  lightKeyOf, lightSentence, lightWarnings, signedPctText, toneOf,
  type ByLight, type LightCell, type LightHorizon, type LightKey, type LightTable, type RegimeExtras, type Seg,
} from '@/lib/reportCardLight';

const CARD = 'bg-[#13161e] border border-white/[0.07] rounded-xl';
const HORIZONS: LightHorizon[] = ['d10', 'd20'];
const fmt = (n: number) => n.toLocaleString('en-US');
const toneColor = (v: number | null) => (toneOf(v) === 'pos' ? LIGHT_POS : toneOf(v) === 'neg' ? LIGHT_NEG : undefined);

function Segs({ segs }: { segs: Seg[] }) {
  return (
    <>
      {segs.map((s, i) => (
        <span key={i} className={s.b ? 'font-bold' : undefined} style={s.tone ? { color: s.tone === 'pos' ? LIGHT_POS : LIGHT_NEG } : undefined}>{s.t}</span>
      ))}
    </>
  );
}

function SmallTag({ cell }: { cell: LightCell }) {
  return isSmallCell(cell.n, cell.nDays)
    ? <span className="ml-1.5 inline-block whitespace-nowrap rounded border border-[#e9b93a]/50 px-1.5 text-[12px] text-[#e9b93a]" data-testid="rc-small">ตัวอย่างน้อย</span>
    : null;
}

function Avg({ cell }: { cell: LightCell | null }) {
  if (!cell || cell.n <= 0) return <span className="text-white/40">—</span>;
  return <b className="tabular-nums" style={{ color: toneColor(cell.avg) }}>{signedPctText(cell.avg)}</b>;
}

function LightLabel({ k, today }: { k: LightKey; today: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className="inline-block h-[11px] w-[11px] rounded-full" style={{ background: LIGHT_DOT[k] }} />
      <b>ไฟ {k}</b>
      <span className="text-white/55">{LIGHT_NAME[k]}</span>
      {today && <span className="rounded bg-[#338ced] px-1.5 text-[12px] font-semibold text-white" data-testid="rc-today">วันนี้</span>}
    </span>
  );
}

/** ตารางไฟ 0–3 × D+10 / D+20 (ทุกกลยุทธ์รวม หรือของสแกนเดียว) */
export function LightTableView({ table, nPass, testid }: { table: LightTable; nPass: number | null; testid: string }) {
  const todayK = lightKeyOf(nPass);
  const th = `px-2 py-2 ${TS.body} font-medium text-white/55 text-right whitespace-nowrap`;
  return (
    <div data-testid={testid}>
      {/* เดสก์ท็อป */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06]">
              <th rowSpan={2} className={`px-2 py-2 text-left ${TS.body} font-medium text-white/55`}>ไฟ</th>
              {HORIZONS.map(h => <th key={h} colSpan={5} className={`px-2 pt-2 text-center ${TS.body} font-medium text-white/70`}>ถือ {h === 'd10' ? 10 : 20} วัน ({HORIZON_LABEL[h]})</th>)}
            </tr>
            <tr className="border-b border-white/[0.06]">
              {HORIZONS.flatMap(h => ['เฉลี่ย', 'ชนะ', 'n', 'วัน', '±SE'].map(c => <th key={`${h}${c}`} className={th}>{c}</th>))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {LIGHT_KEYS.map(k => (
              <tr key={k} data-light={k} className={todayK === k ? 'bg-[#338ced]/[0.13] outline outline-1 outline-[#338ced]/50' : undefined}>
                <th scope="row" className={`px-2 py-2.5 text-left ${TS.tableCell} font-medium`}><LightLabel k={k} today={todayK === k} /></th>
                {HORIZONS.flatMap(h => {
                  const c = table[k][h];
                  const cls = `px-2 py-2.5 text-right tabular-nums ${TS.tableCell}`;
                  return c && c.n > 0 ? [
                    <td key={`${h}a`} className={cls}><Avg cell={c} /></td>,
                    <td key={`${h}w`} className={cls}>{c.winPct != null ? `${c.winPct.toFixed(1)}%` : '—'}</td>,
                    <td key={`${h}n`} className={cls}>{fmt(c.n)}<SmallTag cell={c} /></td>,
                    <td key={`${h}d`} className={cls}>{c.nDays != null ? fmt(c.nDays) : '—'}</td>,
                    <td key={`${h}s`} className={`${cls} text-white/55`}>{c.se != null ? `±${c.se.toFixed(2)}` : '—'}</td>,
                  ] : [<td key={`${h}e`} colSpan={5} className={`${cls} text-center text-white/40`}>—</td>];
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* มือถือ: การ์ดต่อไฟ · 2 คอลัมน์ (D+10 | D+20) */}
      <div className="md:hidden space-y-2.5">
        {LIGHT_KEYS.map(k => (
          <div key={k} data-light={k} className={`rounded-xl border p-3 ${todayK === k ? 'border-[#338ced]/60 bg-[#338ced]/[0.13]' : 'border-white/[0.07]'}`}>
            <div className={`${TS.tableCell} mb-2`}><LightLabel k={k} today={todayK === k} /></div>
            <div className="grid grid-cols-2 gap-3">
              {HORIZONS.map(h => {
                const c = table[k][h];
                return (
                  <div key={h} className="min-w-0">
                    <div className={`${TS.body} text-white/55`}>{HORIZON_LABEL[h]}</div>
                    <div className="text-[20px] leading-tight"><Avg cell={c} /></div>
                    {c && c.n > 0 && (
                      <div className={`${TS.body} text-white/70 tabular-nums`}>
                        ชนะ {c.winPct != null ? `${c.winPct.toFixed(1)}%` : '—'}
                        <div>n {fmt(c.n)}{c.nDays != null ? ` · ${fmt(c.nDays)} วัน` : ''}</div>
                        <div className="text-white/55">{c.se != null ? `±${c.se.toFixed(2)}` : '—'}</div>
                        <SmallTag cell={c} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Sentence({ segs, testid }: { segs: Seg[]; testid: string }) {
  return (
    <p className={`rounded-r-xl border-l-4 border-[#e76624] bg-[#13161e] px-4 py-3 text-[18px] leading-relaxed text-white ${READABLE}`} data-testid={testid}>
      <Segs segs={segs} />
    </p>
  );
}

function Warn({ days, extras }: { days: ByLight['days']; extras: RegimeExtras | null }) {
  return (
    <div className="rounded-xl border-2 border-[#e76624] bg-[#e76624]/[0.08] px-4 py-3" data-testid="rc-light-warn">
      <b className={`block ${TS.tableCell} text-[#f3b08a]`}>อ่านก่อนใช้ตัวเลข</b>
      <ul className={`mt-1 list-disc space-y-1 pl-5 ${TS.tableCell} text-white/90`}>
        {lightWarnings(days, extras).map((segs, i) => <li key={i}><Segs segs={segs} /></li>)}
      </ul>
    </div>
  );
}

function SectionCard({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className={`${CARD} p-4`}>
      <h2 className={`${TS.sectionTitle} text-white`}>{title}{sub && <span className="ml-2 font-normal text-white/55">{sub}</span>}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** ตารางรายกลยุทธ์ × ไฟ (D+20 · เฉลี่ย ± SE · n) */
function StrategyByLight({ data }: { data: ByLight }) {
  const keys = SCAN_ORDER.filter(k => data.scans[k] && LIGHT_KEYS.some(l => (data.scans[k][l].d20?.n ?? 0) > 0));
  if (keys.length === 0) return null;
  const cellOf = (scan: string, k: LightKey) => data.scans[scan][k].d20;
  const excluded = (scan: string) => data.allScans != null && !data.allScans.includes(scan);
  const longNote = (scan: string) => {
    const first = data.scanDays?.[scan]?.first;
    return isLongHistory(first) ? <span className={`block ${TS.body} font-normal text-[#EF9F27]`} data-testid="rc-light-long">ตั้งแต่ {fmtShortDate(first!)} · ยาวกว่าสูตรอื่น</span> : null;
  };
  const body = (scan: string, k: LightKey) => {
    const c = cellOf(scan, k);
    if (!c || c.n <= 0) return <span className="text-white/40">—</span>;
    return (
      <>
        <b className="tabular-nums" style={{ color: toneColor(c.avg) }}>{signedPctText(c.avg)}</b>
        <span className="ml-1 tabular-nums text-white/55">{c.se != null ? `±${c.se.toFixed(2)}` : ''}</span>
        <div className={`${TS.body} tabular-nums text-white/55`}>n {fmt(c.n)}{c.nDays != null ? ` · ${fmt(c.nDays)} วัน` : ''}<SmallTag cell={c} /></div>
      </>
    );
  };
  return (
    <SectionCard title="รายกลยุทธ์ × ไฟ" sub="ถือ 20 วัน · เฉลี่ย ± SE">
      <div className="hidden md:block overflow-x-auto" data-testid="rc-strat-table">
        <table className="w-full min-w-[720px] border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06]">
              <th className={`px-2 py-2 text-left ${TS.body} font-medium text-white/55`}>กลยุทธ์</th>
              {LIGHT_KEYS.map(k => <th key={k} className={`px-2 py-2 text-right ${TS.body} font-medium text-white/55`}><LightLabel k={k} today={false} /></th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {keys.map(scan => (
              <tr key={scan} data-strat={scan}>
                <th scope="row" className={`px-2 py-2.5 text-left ${TS.tableCell} font-medium`}>
                  {SCAN_LABELS[scan] ?? scan}{excluded(scan) && <span className={`ml-1 ${TS.body} font-normal text-white/55`}>(ไม่รวมในผลรวม)</span>}{longNote(scan)}
                </th>
                {LIGHT_KEYS.map(k => <td key={k} data-light={k} className={`px-2 py-2.5 text-right ${TS.tableCell}`}>{body(scan, k)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="md:hidden space-y-2.5" data-testid="rc-strat-cards">
        {keys.map(scan => (
          <div key={scan} data-strat={scan} className="rounded-xl border border-white/[0.07] p-3">
            <div className={`${TS.tableCell} font-semibold`}>
              {SCAN_LABELS[scan] ?? scan}{excluded(scan) && <span className={`ml-1 ${TS.body} font-normal text-white/55`}>(ไม่รวมในผลรวม)</span>}{longNote(scan)}
            </div>
            {LIGHT_KEYS.map(k => (
              <div key={k} data-light={k} className={`mt-1.5 ${TS.body}`}>
                <LightLabel k={k} today={false} /> <span className="ml-1 text-[14px]">{body(scan, k)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className={`mt-2 ${TS.body} text-white/55 ${READABLE}`}>กลยุทธ์ไหนมีไม่ถึง {RC_SMALL_DAYS} วันสัญญาณหรือ n ไม่ถึง {RC_SMALL_N} จะติดป้าย &ldquo;ตัวอย่างน้อย&rdquo; · ไฟ 3 มีวันน้อย จึงอ่านเป็นภาพคร่าวๆ เท่านั้น</p>
    </SectionCard>
  );
}

/** A: ส่วนใหม่ของ /report-card (วางบนสุด) — ไม่มี by_light → ไม่เรียก component นี้ */
export function ReportCardLightA({ data, nPass, extras }: { data: ByLight; nPass: number | null; extras: RegimeExtras | null }) {
  const k = lightKeyOf(nPass);
  const sentence = k && data.all ? lightSentence(nPass, data.all[k].d20, null) : null;
  return (
    <div className="space-y-3" data-testid="rc-light-a">
      {sentence && <Sentence segs={sentence} testid="rc-light-sentence" />}
      {data.all && (
        <SectionCard title="ผลทุกกลยุทธ์รวม แยกตามไฟ">
          <LightTableView table={data.all} nPass={nPass} testid="rc-light-all" />
          <p className={`mt-2 ${TS.body} text-white/55 ${READABLE}`}>
            {LIGHT_TABLE_NOTE}
            {data.allScans && ` · ผลรวม = ${data.allScans.map(s => SCAN_LABELS[s] ?? s).join(' + ')}`}
          </p>
        </SectionCard>
      )}
      <Warn days={data.days} extras={extras} />
      <StrategyByLight data={data} />
    </div>
  );
}

/** B: ส่วนใหม่ของ /report-card/<สแกน> — สแกนนั้นไม่มี by_light → null */
export function ReportCardLightB({ scanKey, data, nPass, extras }: { scanKey: string; data: ByLight; nPass: number | null; extras: RegimeExtras | null }) {
  const table = data.scans[scanKey];
  if (!table) return null;
  const k = lightKeyOf(nPass);
  const label = SCAN_LABELS[scanKey] ?? scanKey;
  const sentence = k ? lightSentence(nPass, table[k].d20, label) : null;
  return (
    <div className="space-y-3" data-testid="rc-light-b">
      {sentence && <Sentence segs={sentence} testid="rc-light-sentence" />}
      <SectionCard title={`${label} แยกตามไฟ`}>
        <LightTableView table={table} nPass={nPass} testid="rc-light-scan" />
        <p className={`mt-2 ${TS.body} text-white/55 ${READABLE}`}>{LIGHT_TABLE_NOTE}</p>
      </SectionCard>
      <Warn days={data.days} extras={extras} />
      {scanKey === 'sepa' && <p className={`${TS.tableCell} text-white/80`} data-testid="rc-sepa-score">{SEPA_SCORE_NOTE}</p>}
    </div>
  );
}
