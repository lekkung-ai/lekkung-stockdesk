'use client';
// หน้าหุ้น: งบการเงินเต็ม — กำไรขาดทุน / งบดุล / กระแสเงินสด · รายไตรมาส/รายปี (lib/statements.ts)
import { useState, type ReactNode } from 'react';
import { ROWS, periodLabel, yoy, type PeriodKind, type RowDef, type StatementId, type Statements } from '@/lib/statements';

const TABS: [StatementId, string][] = [['income', 'กำไรขาดทุน'], ['balance', 'งบดุล'], ['cash', 'กระแสเงินสด']];
const KINDS: [PeriodKind, string][] = [['quarterly', 'รายไตรมาส'], ['annual', 'รายปี']];
const MUTED = 'text-[#a3aabb]';

function fmt(v: number | null | undefined, kind: RowDef['kind']) {
  if (v == null) return '—';
  if (kind === 'percent') return `${v.toFixed(1)}%`;
  if (kind === 'number') return v.toFixed(2);
  const m = v / 1e6;
  return m.toLocaleString('en-US', { maximumFractionDigits: Math.abs(m) < 100 ? 1 : 0 });
}
function Seg<T extends string>({ items, value, onChange, label }: { items: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border border-white/[0.09] p-0.5">
      {items.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`min-h-11 rounded-md px-3 text-[15px] transition-colors ${value === id ? 'bg-white/[0.1] font-semibold text-[#eceef3]' : `${MUTED} hover:text-white`}`}>{text}</button>
      ))}
    </div>
  );
}

/** top = งบล่าสุด (F45) · children = ปันผล + ลิงก์ · hideDe = กลุ่มการเงิน (หนี้คือเงินฝาก เทียบไม่ได้ · มีแถวรายได้ดอกเบี้ยสุทธิแทน) */
export default function StockFinancials({ data, top, children, hideDe = false }: { data: Statements; top?: ReactNode; children?: ReactNode; hideDe?: boolean }) {
  const [older, setOlder] = useState(false);
  const [tab, setTab] = useState<StatementId>('income');
  const [want, setKind] = useState<PeriodKind>('quarterly');
  const kinds = KINDS.filter(([k]) => data[k].periods.length > 0);
  if (!kinds.length) return null;
  const kind = kinds.some(([k]) => k === want) ? want : kinds[0][0];
  const set = data[kind];
  const rows = ROWS[tab].filter(r => set.rows[r.key] && r.key !== (hideDe ? 'de' : 'nii'));
  // จอแคบ: เห็น 3 งวดล่าสุดก่อน จะได้ไม่ต้องเลื่อนข้าง
  const col = (i: number) => (i >= 3 && !older ? 'max-sm:hidden' : '');
  return (
    <section data-testid="financials-full">
      <div className="rounded-xl border border-white/[0.07] bg-[#13161e] p-4">
        {top}
        <div className="mb-3 flex flex-wrap gap-2">
          <Seg label="เลือกงบ" items={TABS} value={tab} onChange={setTab} />
          <Seg label="เลือกงวด" items={kinds} value={kind} onChange={setKind} />
        </div>
        {rows.length === 0 ? <p className={`py-6 text-center text-[15px] ${MUTED}`}>Yahoo ไม่มีข้อมูลงบนี้ของหุ้นตัวนี้</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[15px] tabular-nums">
              <thead>
                <tr className="border-b border-white/[0.08]">
                  <th scope="col" className={`sticky left-0 bg-[#13161e] py-2 pr-3 text-left font-medium ${MUTED}`}>ล้าน{data.currency && data.currency !== 'THB' ? ` ${data.currency}` : 'บาท'}</th>
                  {set.periods.map((p, i) => <th key={p} scope="col" className={`${col(i)} whitespace-nowrap px-2 py-2 text-right sm:px-3 font-medium ${MUTED}`}>{periodLabel(p, kind)}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map(r => (
                  <tr key={r.key}>
                    <th scope="row" className={`sticky left-0 min-w-[112px] bg-[#13161e] py-2 pr-3 text-left ${r.strong ? 'font-semibold text-[#eceef3]' : 'font-normal text-[#b4bac8]'}`}>{r.label}</th>
                    {set.rows[r.key].map((v, i) => {
                      const g = tab === 'income' && r.strong ? yoy(set, r.key, i) : null;
                      return (
                        <td key={set.periods[i]} className={`${col(i)} whitespace-nowrap px-2 py-2 text-right sm:px-3 align-top ${v != null && v < 0 ? 'text-[#E24B4A]' : 'text-[#eceef3]'} ${r.strong ? 'font-semibold' : ''}`}>
                          {fmt(v, r.kind)}
                          {g != null && <span className={`block text-[14px] font-normal ${g >= 0 ? 'text-[#1D9E75]' : 'text-[#E24B4A]'}`}>{g >= 0 ? '+' : ''}{g.toFixed(1)}%</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {set.periods.length > 3 && <button type="button" aria-expanded={older} onClick={() => setOlder(o => !o)} className="min-h-11 text-[15px] font-medium text-[#a5b2ff] sm:hidden">{older ? 'ดูแค่ 3 งวดล่าสุด' : 'ดูงวดก่อนหน้า'}</button>}
        <p className={`mt-3 text-[14px] ${MUTED}`}>ที่มา: Yahoo Finance · หัวตารางคือวันสิ้นงวด{tab === 'income' ? ' · % เทียบงวดเดียวกันปีก่อน' : ''} · ช่อง — คือ Yahoo ไม่มีตัวเลข</p>
        {children}
      </div>
    </section>
  );
}
