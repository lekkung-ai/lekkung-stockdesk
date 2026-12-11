'use client';

// ช่อง RS line ใต้กราฟราคาในหน้าหุ้น — เส้น RS (ราคาปิด ÷ SET) + เส้นเฉลี่ย 30 วัน · แกน y เดียว · ไม่มี Blue Dot
// ข้อมูล: ไฟล์ต่อหุ้น public/generated/rs-line/<T>.json (static asset · ไม่ผ่าน server function) · สูตรอยู่ใน pipeline
// ไม่มีไฟล์ / ข้อมูลเสีย → "ยังไม่มีข้อมูล RS line" · ทบทวนตอน refactor: RS line
import { useEffect, useRef, useState } from 'react';
import { createChart, LineSeries, ColorType } from 'lightweight-charts';
import type { Time } from 'lightweight-charts';
import { fmtRsLine, parseRsLine, RS_LINE_EMPTY, RS_LINE_FORMULA, RS_LINE_URL, rsLineMinMove, rsLineShown, type RsLineData } from '@/lib/rsLine';

const RS_COLOR = '#338ced';
const MA_COLOR = '#e76624';

/** ช่วงที่เห็นตอนเปิด = 6 เดือน (ค่าเริ่มต้นเดียวกับกราฟราคา) · เลื่อน / ซูมดูได้ถึง 1 ปี (ข้อมูลจาก pipeline 1 ปี) */
function sixMonthsAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 6);
  return d.toISOString().slice(0, 10);
}

/** hasFile = server รู้ว่าหุ้นนี้มีไฟล์ RS line ไหม (lib/rsLineManifest) · false = ไม่ขอไฟล์ (กันเกิด 404) · null / ไม่ส่ง = ไม่รู้ → ขอไฟล์ */
export default function RsLineChart({ ticker, height = 160, hasFile = null }: { ticker: string; height?: number; hasFile?: boolean | null }) {
  const ref = useRef<HTMLDivElement>(null);
  // ผลโหลดผูกกับ ticker: เปลี่ยนหุ้น → ผลเดิมไม่ตรง ticker = กำลังโหลด (ไม่ต้อง setState รีเซ็ตใน effect)
  const [loaded, setLoaded] = useState<{ ticker: string; data: RsLineData | null } | null>(null);
  const data = loaded?.ticker === ticker ? loaded.data : null;
  const status: 'loading' | 'ready' | 'empty' = hasFile === false ? 'empty' : loaded?.ticker !== ticker ? 'loading' : data ? 'ready' : 'empty';

  useEffect(() => {
    if (hasFile === false) return;
    let cancelled = false;
    fetch(RS_LINE_URL(ticker))
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (cancelled) return;
        setLoaded({ ticker, data: parseRsLine(j) });
      })
      .catch(() => { if (!cancelled) setLoaded({ ticker, data: null }); });
    return () => { cancelled = true; };
  }, [ticker, hasFile]);

  useEffect(() => {
    if (status !== 'ready' || !data || !ref.current) return;
    const chart = createChart(ref.current, {
      layout: { background: { type: ColorType.Solid, color: '#13161e' }, textColor: '#6b7280' },
      grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
      width: ref.current.clientWidth,
      height,
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.08)' },
      localization: { priceFormatter: fmtRsLine },
    });
    // แสดง × 100 ทศนิยมปรับตามขนาด (แกน · ป้ายราคา · crosshair · fmtRsLine ที่เดียว) · ค่าในไฟล์ยังเป็นอัตราส่วนดิบ
    const rsShown = data.points.map(p => ({ time: p.time as Time, value: rsLineShown(p.rs) }));
    const ma = data.points.filter(p => p.ma != null).map(p => ({ time: p.time as Time, value: rsLineShown(p.ma as number) }));
    const priceFormat = { type: 'custom' as const, formatter: fmtRsLine, minMove: rsLineMinMove([...rsShown, ...ma].map(x => x.value)) };
    chart.addSeries(LineSeries, { color: RS_COLOR, lineWidth: 2, priceLineVisible: false, priceFormat }).setData(rsShown);
    if (ma.length) {
      chart.addSeries(LineSeries, { color: MA_COLOR, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, priceFormat }).setData(ma);
    }
    const last = data.points[data.points.length - 1].time;
    const from = sixMonthsAgo();
    if (from < last) chart.timeScale().setVisibleRange({ from: from as Time, to: last as Time });
    const ro = new ResizeObserver(() => { if (ref.current) chart.applyOptions({ width: ref.current.clientWidth }); });
    ro.observe(ref.current);
    return () => { ro.disconnect(); chart.remove(); };
  }, [status, data, height]);

  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl overflow-hidden" data-testid="rs-line">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 border-b border-white/[0.06] text-[12px] text-white/50">
        <span className="text-[14px] font-semibold text-white/85">RS line</span>
        <span className="flex items-center gap-1.5" title={`RS = ${RS_LINE_FORMULA} (แสดงเป็นเปอร์เซ็นต์ของอัตราส่วน · ค่าในไฟล์ข้อมูลเป็นอัตราส่วนดิบ)`}><span className="h-0.5 w-3 rounded-full" style={{ background: RS_COLOR }} />RS = {RS_LINE_FORMULA}</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full" style={{ background: MA_COLOR }} />เฉลี่ย {data?.maWindow ?? 30} วัน</span>
        <span>เส้นขึ้น = ชนะตลาด (แม้ราคาจะลง)</span>
        {data?.asOf && <span className="ml-auto tabular-nums text-white/35">ถึง {data.asOf}</span>}
      </div>
      {status === 'ready'
        ? <div ref={ref} style={{ height }} />
        : <div className="flex items-center justify-center text-[13px] text-white/35" style={{ height }} data-testid="rs-line-empty">
            {status === 'loading' ? 'กำลังโหลด RS line…' : RS_LINE_EMPTY}
          </div>}
    </div>
  );
}
