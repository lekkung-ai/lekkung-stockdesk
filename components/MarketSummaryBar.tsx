import Link from 'next/link';
import type { OvCheck, OvLight } from '@/lib/overviewData';

// แถบสรุปตลาด (Overview v2) — ไฟสัญญาณ 3 ข้อจาก overview.json (build_overview.py) · ประโยคมาจาก template
// ใน data_engine overview_config.py (ไม่ใช้ AI) · light = null → ข้อความ "ยังไม่มีข้อมูล…"

const COLOR = {
  red: { label: 'ระวัง', dot: 'bg-[#ef4444] shadow-[0_0_10px_#ef4444]', text: 'text-[#fca5a5]', card: 'border-[#7f1d1d] bg-gradient-to-r from-[#2a1114] to-[#13161e]' },
  yellow: { label: 'เลือกเฉพาะตัว', dot: 'bg-[#f59e0b] shadow-[0_0_10px_#f59e0b]', text: 'text-[#fcd34d]', card: 'border-[#78350f] bg-gradient-to-r from-[#2a2010] to-[#13161e]' },
  green: { label: 'เปิดไม้ได้ปกติ', dot: 'bg-[#22c55e] shadow-[0_0_10px_#22c55e]', text: 'text-[#86efac]', card: 'border-[#14532d] bg-gradient-to-r from-[#0f241c] to-[#13161e]' },
} as const;

const CHECK_LABEL: Record<string, string> = {
  market_stage: 'สภาพตลาด',
  index_phase: 'ช่วงดัชนี (RS-7)',
  ftd_or_breadth: 'FTD / Breadth',
};

const n = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

function checkValue(c: OvCheck): string {
  const v = c.value;
  if (c.key === 'market_stage') return typeof v.stage === 'string' ? v.stage : '—';
  if (c.key === 'index_phase') {
    const p = typeof v.phase === 'string' ? v.phase : null;
    return p === 'A' || p === 'B' || p === 'C' ? `ช่วง ${p}` : 'ไม่เข้าช่วง';
  }
  if (c.key === 'ftd_or_breadth') {
    if (v.ftd_within === true) return 'มี FTD';
    const ma50 = n(v.pct_above_ma50);
    return c.pass && ma50 != null ? `เหนือ SMA50 ${ma50.toFixed(0)}%` : 'ยังไม่มี FTD';
  }
  return c.pass ? 'ผ่าน' : 'ไม่ผ่าน';
}

export default function MarketSummaryBar({ light, asOfLabel }: { light: OvLight | null; asOfLabel: string | null }) {
  if (!light) {
    return (
      <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-5" data-testid="home-summary-empty">
        <p className="text-[12px] font-semibold text-white/40">สรุปตลาด</p>
        <p className="text-[14px] text-white/55 mt-1.5">ยังไม่มีข้อมูลไฟสัญญาณ — ดูสภาพตลาดได้ที่ <Link href="/breadth" className="text-[#7dd3fc] hover:underline">Breadth →</Link></p>
      </div>
    );
  }
  const c = COLOR[light.color];
  return (
    <div className={`border rounded-xl p-5 ${c.card}`} data-testid="home-summary" data-light={light.color}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[12px] font-semibold text-white/45">สรุปตลาด{asOfLabel ? ` · ณ ปิด ${asOfLabel}` : ''}</p>
        {light.sizeLabel && (
          <span className={`text-[13px] font-semibold px-2.5 py-0.5 rounded-md bg-black/25 ${c.text}`} data-testid="home-summary-size">
            ใช้เงินในพอร์ต {light.sizeLabel}
          </span>
        )}
      </div>
      <p className={`text-[22px] font-bold mt-1 flex items-center ${c.text}`}>
        <span className={`inline-block w-3.5 h-3.5 rounded-full mr-2.5 ${c.dot}`} />
        {c.label}
        {light.nPass != null && <span className="text-[13px] font-medium text-white/40 ml-2">ผ่าน {light.nPass}/3 ข้อ</span>}
      </p>
      {light.sentence && <p className="text-[16px] font-semibold text-white/90 mt-1.5" data-testid="home-summary-sentence">{light.sentence}</p>}
      {light.checks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-3.5">
          {light.checks.map(ck => (
            <div key={ck.key} className="bg-[#10131b] border border-white/[0.07] rounded-lg px-3 py-2.5">
              <p className="text-[12px] text-white/40">{CHECK_LABEL[ck.key] ?? ck.key}</p>
              <p className={`text-[16px] font-bold mt-0.5 ${ck.pass ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>
                {ck.pass ? '✓ ' : '✗ '}{checkValue(ck)}
              </p>
              {ck.hint && <p className="text-[12px] text-white/50 mt-0.5">{ck.hint}</p>}
            </div>
          ))}
        </div>
      )}
      {light.action && (
        <p className="mt-3 text-[14px] px-3 py-2 rounded-lg bg-[#1a1e29] text-white/80">
          แปลว่า: <b className={c.text}>{light.action}</b>
        </p>
      )}
      <p className="mt-2.5 text-[12px] text-white/35">
        ผ่าน = Uptrend · ช่วง C · มี FTD ใน 25 วันหรือหุ้นเหนือ SMA50 ถึงเกณฑ์ · ผ่าน 0 ข้อ = ระวัง · 1–2 ข้อ = เลือกเฉพาะตัว · 3 ข้อ = เปิดไม้ได้ปกติ ·
        ประโยคสร้างจากกติกา ไม่ใช้ AI · <Link href="/breadth" className="text-[#7dd3fc] hover:underline">Breadth →</Link>
      </p>
    </div>
  );
}
