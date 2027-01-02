'use client';
// /news?tab=search — ค้นหัวข้อข่าวย้อนหลังด้วยคำ ชื่อหุ้น หรือหัวข้อ · โหลดคลังทีละเดือนจากใหม่ไปเก่า
import { useEffect, useMemo, useState } from 'react';
import NewsCard from '@/components/NewsCard';
import { TOPICS, matcher, searchMonth, type NewsMonth } from '@/lib/newsSearch';

const FIRST = 3, PAGE = 30;
const MUTED = 'text-[#a3aabb]';
const url = (f: string) => `/generated/news-index/${f}.json`;
const json = (f: string) => fetch(url(f)).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
const monthTh = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('th-TH', { month: 'short', year: '2-digit', timeZone: 'UTC' });
type Kind = 'all' | 'set' | 'press';

export default function NewsSearch({ initialQuery }: { initialQuery: string }) {
  const [q, setQ] = useState(initialQuery);
  const [topic, setTopic] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('all');
  const [months, setMonths] = useState<string[] | null>(null);
  const [want, setWant] = useState(FIRST);
  const [data, setData] = useState<Record<string, NewsMonth>>({});
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    json('months').then(j => { if (live) setMonths(j.months); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const next = months?.slice(0, want).find(m => !data[m]);
  useEffect(() => {
    if (!next) return;
    let live = true;
    json(next).then(j => { if (live) setData(d => ({ ...d, [next]: j })); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [next]);

  const match = useMemo(() => matcher(q, topic), [q, topic]);
  const loaded = useMemo(() => (months ?? []).filter(m => data[m]), [months, data]);
  const hits = useMemo(() => (match ? loaded.flatMap(m => searchMonth(data[m], match)).filter(h => kind === 'all' || h.source.startsWith('SET') === (kind === 'set')) : []), [match, loaded, data, kind]);
  const older = months?.[want];
  const reset = () => setShown(PAGE);

  return (
    <div className="space-y-4" data-testid="news-search">
      <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#13161e] p-4">
        <input type="search" value={q} onChange={e => { setQ(e.target.value); reset(); }} aria-label="คำที่ต้องการค้นในข่าว"
          placeholder="พิมพ์คำหรือชื่อหุ้น เช่น CBG ปันผล"
          className="min-h-12 w-full rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 text-[16px] text-white placeholder:text-[#848ca0] focus:border-[#8b9cff] focus:outline-none" />
        <div className="flex flex-wrap gap-2" role="group" aria-label="หัวข้อ">
          {TOPICS.map(t => (
            <button key={t.id} type="button" aria-pressed={topic === t.id} onClick={() => { setTopic(topic === t.id ? null : t.id); reset(); }}
              className={`min-h-11 rounded-lg border px-3 text-[15px] transition-colors ${topic === t.id ? 'border-[#8b9cff]/60 bg-[#8b9cff]/20 font-semibold text-white' : `border-white/[0.09] ${MUTED} hover:text-white`}`}>{t.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="แหล่งข่าว">
          {([['all', 'ทุกแหล่ง'], ['set', 'ประกาศ SET'], ['press', 'สำนักข่าว']] as [Kind, string][]).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => { setKind(id); reset(); }}
              className={`min-h-11 rounded-lg px-3 text-[15px] ${kind === id ? 'bg-white/[0.12] font-semibold text-white' : `${MUTED} hover:text-white`}`}>{label}</button>
          ))}
        </div>
      </div>

      {failed && <p className="text-[15px] text-[#EF9F27]">โหลดคลังข่าวไม่ครบ ลองเปิดหน้านี้ใหม่</p>}
      {!match ? <p className={`py-6 text-center text-[15px] ${MUTED}`}>พิมพ์คำที่อยากหา หรือกดหัวข้อด้านบน</p> : (
        <>
          <p className={`text-[15px] ${MUTED}`} aria-live="polite">
            พบ <span className="font-semibold text-white">{hits.length.toLocaleString('en-US')}</span> ข่าว
            {loaded.length > 0 && ` · ${monthTh(loaded[loaded.length - 1])}${loaded.length > 1 ? ` – ${monthTh(loaded[0])}` : ''}`}{next && !failed && ' · กำลังโหลด…'}
          </p>
          {hits.length > 0 && (
            <div className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-[#13161e]">
              {hits.slice(0, shown).map(h => (
                <NewsCard key={h.link} item={{ title: h.title, link: h.link, ts: h.ts, source: h.source, sentiment: 'neu', tickers: h.ticker ? [h.ticker] : undefined }}
                  onTickerClick={t => { setQ(t); reset(); }} />
              ))}
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {hits.length > shown && <button type="button" onClick={() => setShown(s => s + PAGE)} className="min-h-11 rounded-lg border border-white/[0.12] px-4 text-[15px] text-white hover:bg-white/[0.06]">ดูต่ออีก {Math.min(PAGE, hits.length - shown)} ข่าว</button>}
            {older && !next && <button type="button" onClick={() => setWant(w => w + 2)} className="min-h-11 rounded-lg border border-white/[0.12] px-4 text-[15px] text-white hover:bg-white/[0.06]">ค้นย้อนไปก่อน {monthTh(months![want - 1])}</button>}
          </div>
        </>
      )}
    </div>
  );
}
