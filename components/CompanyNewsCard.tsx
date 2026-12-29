'use client';

// หน้าแรก "ข่าวบริษัทที่ควรรู้" · แถวคัดมาแล้วจาก lib/homeEvents companyNews (server) · ที่นี่ตัดข่าวที่เก่าเกินตามวันจริงของผู้ใช้
import Link from 'next/link';
import { fmtDay } from '@/lib/capitalCalc';
import { HOME_ROWS, NEWS_BACK_TRADING_DAYS, recentNews, type CompanyNews } from '@/lib/homeEvents';
import { safeLink } from '@/lib/newsFlags';
import { useBangkokToday } from './useBangkokToday';

const TAG: Record<string, string> = {
  red: 'bg-rose-500/15 text-rose-300 border-rose-500/40', blue: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  purple: 'bg-violet-500/15 text-violet-300 border-violet-500/40', gray: 'bg-white/[0.06] text-white/70 border-white/20',
};

/** rows = null → อ่านไฟล์ข่าวไม่ได้ */
export default function CompanyNewsCard({ rows, asOf }: { rows: CompanyNews[] | null; asOf: string }) {
  const today = useBangkokToday(asOf);
  const shown = rows ? recentNews(rows, today).slice(0, HOME_ROWS) : [];
  return (
    <section className="min-w-0 rounded-xl border border-white/[0.07] bg-[#13161e] p-4" data-testid="home-company-news">
      <h2 className="mb-2 text-[14px] font-semibold text-white">ข่าวบริษัทที่ควรรู้</h2>
      {rows == null ? (
        <p className="py-2 text-[13px] text-white/45">ยังโหลดข่าวบริษัทไม่ได้</p>
      ) : shown.length === 0 ? (
        <p className="py-2 text-[13px] text-white/45">ไม่มีข่าวสำคัญใน {NEWS_BACK_TRADING_DAYS} วันทำการ</p>
      ) : shown.map(n => {
        const href = safeLink(n.link);
        return (
          <div key={`${n.ticker}-${n.label}`} className="border-t border-white/[0.05] py-1.5 first-of-type:border-t-0" data-testid="company-news-row" data-ticker={n.ticker}>
            <div className="flex flex-wrap items-center gap-x-2">
              <Link href={`/stock/${n.ticker}`} prefetch={false} className="text-[14px] font-bold text-blue-400 hover:text-blue-300">{n.ticker}</Link>
              <span className={`rounded border px-1.5 text-[13px] ${TAG[n.severity] ?? TAG.gray}`}>{n.label}</span>
              <span className="ml-auto whitespace-nowrap text-[13px] text-white/55">{fmtDay(n.date, today)}</span>
            </div>
            {href ? (
              <a href={href} target="_blank" rel="noopener noreferrer" title={n.title} className="line-clamp-2 break-words text-[13px] text-white/75 hover:text-white hover:underline">{n.title}</a>
            ) : <p title={n.title} className="line-clamp-2 break-words text-[13px] text-white/75">{n.title}</p>}
          </div>
        );
      })}
      <Link href="/news" className="mt-1 inline-flex items-center text-[13px] text-[#7dd3fc] hover:underline max-md:min-h-11">ดูข่าวทั้งหมด →</Link>
    </section>
  );
}
