'use client';
// หน้าหุ้น: บริษัททำธุรกิจอะไร (Yahoo assetProfile · ต้นฉบับอังกฤษ) + ปุ่มสรุปเป็นไทยผ่าน AI ที่หน้าหุ้นใช้อยู่แล้ว
import { useState } from 'react';
import type { CompanyProfile } from '@/lib/companyProfile';

const MUTED = 'text-[#a3aabb]';
const LINK = 'text-[#8b9cff] hover:text-[#b4bfff]';

export default function CompanyProfileCard({ ticker, data, sector, subsector }: { ticker: string; data: CompanyProfile; sector: string | null; subsector: string | null }) {
  const [open, setOpen] = useState(false);
  const [thai, setThai] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const officers = data.officers ?? []; // คำตอบเก่าที่เบราว์เซอร์จำไว้อาจยังไม่มีช่องนี้
  const facts: [string, string][] = [];
  if (sector) facts.push(['กลุ่ม', subsector && subsector !== sector ? `${sector} · ${subsector}` : sector]);
  if (data.industry) facts.push(['อุตสาหกรรม', data.industry]);
  if (data.employees) facts.push(['พนักงาน', `${data.employees.toLocaleString('en-US')} คน`]);
  if (data.city) facts.push(['สำนักงานใหญ่', data.city]);

  if (data.insidersPct != null) facts.push(['คนใน/ผู้ถือรายใหญ่ถือ', `${data.insidersPct.toFixed(1)}%`]);
  if (data.institutionsPct != null) facts.push(['สถาบันถือ', `${data.institutionsPct.toFixed(1)}%`]);
  const sec = `https://market.sec.or.th/public/idisc/th/companyprofile/listed/${encodeURIComponent(ticker)}`;
  const fs = `https://market.sec.or.th/public/idisc/th/viewmore/fs-full?searchSymbol=${encodeURIComponent(ticker)}`;

  async function summarize() {
    setState('busy');
    try {
      const r = await fetch('/api/ai-analysis', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker, question: `สรุปเป็นภาษาไทย 2-3 ประโยค ว่าบริษัททำธุรกิจอะไร ใช้เฉพาะข้อความนี้ ไม่ต้องวิเคราะห์หุ้น: ${data.summary!.slice(0, 850)}` }),
      });
      const j = await r.json();
      if (!r.ok || !j.answer) throw new Error();
      setThai(j.answer); setState('idle');
    } catch { setState('error'); }
  }

  return (
    <section data-testid="company-profile">
      <h2 className="mb-3 flex items-center gap-2.5 text-[18px] font-semibold text-[#eceef3]">
        <span className="inline-block h-4 w-[3px] rounded bg-[#34d399]" />ข้อมูลบริษัท
      </h2>
      <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#13161e] p-4">
        {facts.length > 0 && (
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {facts.map(([k, v]) => <div key={k}><dt className={`text-[13px] ${MUTED}`}>{k}</dt><dd className="text-[15px] font-medium text-[#eceef3]">{v}</dd></div>)}
          </dl>
        )}
        {thai && <div className="rounded-lg bg-white/[0.035] px-3 py-2.5"><div className={`text-[13px] ${MUTED}`}>สรุปโดย AI จากข้อความด้านล่าง</div><p className="mt-0.5 whitespace-pre-line text-[16px] leading-relaxed text-[#eceef3]">{thai}</p></div>}
        {data.summary && (
          <>
            <p lang="en" className={`max-w-[75ch] text-[15px] leading-relaxed text-[#b4bac8] ${open ? '' : 'line-clamp-3'}`}>{data.summary}</p>
            <div className="flex flex-wrap items-center gap-x-5">
              {!thai && <button type="button" disabled={state === 'busy'} onClick={summarize} className={`min-h-11 text-[15px] font-semibold ${LINK} disabled:opacity-60`}>{state === 'busy' ? 'กำลังสรุป…' : 'สรุปเป็นไทย'}</button>}
              <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className={`min-h-11 text-[15px] ${LINK}`}>{open ? 'ย่อ' : 'อ่านทั้งหมด'}</button>
              {state === 'error' && <span className="text-[14px] text-[#EF9F27]">สรุปไม่สำเร็จ ลองกดใหม่</span>}
            </div>
          </>
        )}
        {officers.length > 0 && (
          <div>
            <h3 className="mb-1 text-[16px] font-semibold text-[#eceef3]">ผู้บริหาร</h3>
            <ul className="grid gap-x-8 md:grid-cols-2">
              {officers.map(o => (
                <li key={o.name + o.title} className="border-b border-white/[0.05] py-2">
                  <div className="text-[15px] text-[#eceef3]">{o.name}{o.born != null && <span className={MUTED}> · เกิด {o.born + 543}</span>}</div>
                  <div className={`text-[14px] ${MUTED}`}>{o.title}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h3 className="text-[16px] font-semibold text-[#eceef3]">เอกสารทางการ (ก.ล.ต.)</h3>
          <div className="flex flex-wrap gap-x-6">
            <a href={fs} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center text-[15px] ${LINK}`}>งบการเงินฉบับเต็ม ↗</a>
            <a href={sec} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center text-[15px] ${LINK}`}>แบบ 56-1 · คะแนน CG, AGM, CAC, ESG ↗</a>
          </div>
        </div>
        <p className={`text-[13px] ${MUTED}`}>ที่มา: Yahoo Finance{data.website && <> · <a href={data.website} target="_blank" rel="noopener noreferrer" className={LINK}>เว็บไซต์บริษัท</a></>}</p>
      </div>
    </section>
  );
}
