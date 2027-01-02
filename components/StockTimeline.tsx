'use client';

// ส่วน "ไทม์ไลน์" ใต้กราฟของหน้าหุ้น: เส้นทางของหุ้นเรียงตามวัน (สแกน · Stage · ราคา · ผู้ถือหุ้น · เพิ่มทุน · งบ · ข่าว SET)
// ข้อมูล = ไฟล์ที่รวมตอน build (scripts/stock-timeline.mjs) + ปฏิทินเครื่องหมายที่หน้าโหลดอยู่แล้ว (calendar)
import { useEffect, useMemo, useState } from 'react';
import {
  FILTERS, KIND_LABEL, filterEvents, groupByDay, parseTimeline, sincePct, timelineUrl, withCalendar,
  type CalendarLike, type FilterKey, type Timeline, type TimelineEvent, type TimelineKind,
} from '@/lib/stockTimeline';
import { useBangkokToday } from './useBangkokToday';

const META = 'text-[#a3aabb]';
const INK = 'text-[#eceef3]';
/** เริ่มแสดงน้อยวัน (อยู่เหนือส่วนรายละเอียด) · กด "ดูย้อนหลังต่อ" เพิ่มทีละ DAYS_PER_PAGE */
const FIRST_DAYS = 5;
const DAYS_PER_PAGE = 20;
const COLOR: Record<TimelineKind, string> = {
  scan: '#8b9cff', stage: '#7dd3fc', move: '#b4bac8', biglot: '#fcd34d', insider: '#f0abfc', capital: '#EF9F27',
  mark: '#E24B4A', earn: '#1D9E75', div: '#1D9E75', mgmt: '#c4b5fd', deal: '#c4b5fd', other: '#848ca0',
};
const thDay = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok' });

function Row({ e }: { e: TimelineEvent }) {
  const arrow = e.tone === 'up' ? <span className="text-[#1D9E75]">▲ </span> : e.tone === 'down' ? <span className="text-[#E24B4A]">▼ </span> : null;
  return (
    <li className="flex gap-2.5 py-1.5" data-testid="timeline-row" data-kind={e.kind}>
      <span className="w-[72px] shrink-0 text-[13px] font-medium" style={{ color: COLOR[e.kind] }}>{KIND_LABEL[e.kind]}</span>
      <div className="min-w-0">
        <div className={`text-[14px] leading-snug break-words ${INK}`}>
          {arrow}
          {e.link ? <a href={e.link} target="_blank" rel="noopener noreferrer" className="hover:text-[#8b9cff] underline decoration-white/20 underline-offset-2">{e.title}</a> : e.title}
        </div>
        {e.detail && <div className={`text-[13px] mt-0.5 break-words ${META}`}>{e.detail}</div>}
      </div>
    </li>
  );
}

export default function StockTimeline({ ticker, calendar }: { ticker: string; calendar: CalendarLike[] | null }) {
  const [data, setData] = useState<Timeline | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('main');
  const [shown, setShown] = useState(FIRST_DAYS);

  useEffect(() => {
    let live = true;
    fetch(timelineUrl(ticker))
      .then(r => (r.ok ? r.json() : null))
      .then(raw => { const t = parseTimeline(raw, ticker); if (live) { setData(t); setFailed(!t); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [ticker]);

  const today = useBangkokToday(data?.asOf ?? '');
  const events = useMemo(() => withCalendar(data?.events ?? [], calendar), [data, calendar]);
  const days = useMemo(() => groupByDay(filterEvents(events, filter)), [events, filter]);

  if (failed) return <p className={`text-[14px] ${META} text-center py-6`}>โหลดไทม์ไลน์ไม่ได้ ลองรีเฟรชหน้านี้</p>;
  if (!data) return <p className={`text-[13px] ${META} text-center py-6 animate-pulse`}>กำลังโหลดไทม์ไลน์...</p>;

  const ahead = days.filter(d => d.date > today).reverse(); // ใกล้สุดก่อน
  const past = days.filter(d => d.date <= today);
  const visible = past.slice(0, shown);

  const block = (d: (typeof days)[number], future = false) => {
    const pct = future ? null : sincePct(data, d);
    return (
      <section key={d.date} className="border-t border-white/[0.06] py-2 @2xl:grid @2xl:grid-cols-[150px_minmax(0,1fr)] @2xl:gap-3" data-testid="timeline-day" data-date={d.date}>
        <div className="flex @2xl:block items-baseline gap-2 py-1.5">
          <div className={`text-[14px] font-semibold whitespace-nowrap ${INK}`}>{thDay(d.date)}</div>
          {!future && d.price != null && (
            <div className={`text-[13px] whitespace-nowrap ${META}`}>
              ปิด {d.price}
              {pct != null && <span className={pct > 0 ? 'text-[#1D9E75]' : pct < 0 ? 'text-[#E24B4A]' : ''}> · ถึงล่าสุด {pct > 0 ? '+' : ''}{pct.toFixed(1)}%</span>}
            </div>
          )}
        </div>
        <ul>{d.events.map((e, i) => <Row key={`${e.kind}-${i}`} e={e} />)}</ul>
      </section>
    );
  };

  return (
    <div data-testid="stock-timeline">
      <div className="flex gap-1.5 mb-3 max-md:-mx-4 max-md:px-4 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden md:flex-wrap" role="group" aria-label="เลือกหมวดของไทม์ไลน์">
        {FILTERS.map(f => {
          const n = filterEvents(events, f.key).length;
          if (!n && f.key !== filter) return null;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => { setFilter(f.key); setShown(FIRST_DAYS); }}
              className={`shrink-0 whitespace-nowrap px-3 py-1.5 max-md:min-h-11 rounded-full text-[13px] border transition-colors ${filter === f.key ? `${INK} border-[#8b9cff] bg-[#8b9cff]/15` : `${META} border-white/10 hover:text-white`}`}
            >
              {f.label} {n}
            </button>
          );
        })}
      </div>
      {ahead.length > 0 && (
        <div className="mb-4" data-testid="timeline-ahead">
          <h3 className="text-[14px] font-semibold text-[#fbbf24] mb-1">กำลังจะถึง</h3>
          {ahead.map(d => block(d, true))}
        </div>
      )}
      {visible.map(d => block(d))}
      {days.length === 0 && <p className={`text-[14px] ${META} text-center py-6`}>ยังไม่มีเหตุการณ์ในหมวดนี้</p>}
      {past.length > shown && (
        <button type="button" onClick={() => setShown(s => s + DAYS_PER_PAGE)} className="w-full min-h-11 mt-2 text-[14px] text-[#8b9cff] hover:text-[#b4bfff] border-t border-white/[0.06]">
          ดูย้อนหลังต่อ (อีก {past.length - shown} วัน)
        </button>
      )}
      <p className={`text-[13px] ${META} mt-3 leading-relaxed`}>
        ข้อมูลสแกนถึง {data.asOf ? thDay(data.asOf) : '—'}{data.from ? ` · เริ่มเก็บ ${thDay(data.from)} (บางสแกนเริ่มทีหลัง)` : ''} · จบรอบเมื่อหลุดสแกนครบ 5 วัน · % คิดจากราคาปิดดิบ ไม่ปรับปันผล/แตกพาร์/XR ·
        59-2 และ 246-2 ใช้วันที่รายงาน ไม่ใช่วันที่ซื้อขาย · เป็นบันทึกเหตุการณ์ ไม่ใช่สัญญาณซื้อขาย
      </p>
    </div>
  );
}
