// XR / XW ที่เก็บไว้ใน capital_events.json — หน้าปฏิทินใช้เมื่อดึงสดจาก Settrade ไม่ได้ (Vercel มักถูกบล็อก)
import type { CalendarRow } from '@/app/api/corporate-action/route';
import { fmtDay, type CapitalEventsFile } from './capitalCalc';

/** เวลาที่ Settrade ตอบล่าสุด (ISO) · null = ไฟล์ไม่เคยมี XR/XW ที่เชื่อได้ */
export function rightsAsOf(file: CapitalEventsFile | null): string | null {
  const cal = file?.sources?.settrade_calendar;
  return cal?.as_of ?? (cal?.ok ? file?.generated_at ?? null : null);
}

/** "2 ม.ค. 17:02" */
export function rightsStamp(iso: string | null, today: string): string {
  const m = iso?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return m ? `${fmtDay(m[1], today)} ${m[2]}` : '';
}

/** แปลง XR / XW ในไฟล์เป็นแถวรูปเดียวกับ /api/corporate-action */
export function keptRightsRows(file: CapitalEventsFile | null, from: string, to: string): CalendarRow[] {
  if (!rightsAsOf(file)) return [];
  return (file?.events ?? []).flatMap((e): CalendarRow[] => {
    if ((e.kind !== 'XR' && e.kind !== 'XW') || !e.ticker || !e.date || e.date < from || e.date > to) return [];
    const sub = e.subscription && !Array.isArray(e.subscription) ? e.subscription : null;
    const ratio = e.ratio?.text ?? null, price = e.kind === 'XR' ? e.price ?? null : null;
    const what = e.kind === 'XR' ? `สิทธิจองซื้อ${e.rights_for ? ` ${e.rights_for}` : ''}` : e.rights_for ?? 'ใบสำคัญแสดงสิทธิ';
    return [{
      ticker: e.ticker, name: '', caType: e.kind, bucket: e.kind, xDate: e.date,
      detail: `${what}${ratio ? ` อัตราส่วน ${ratio}` : ''}${price != null ? ` ราคา ${price} บาท` : ''}`,
      payDate: sub?.end ?? sub?.begin ?? null, dividendAmount: null, ratio, subscriptionPrice: price,
      allotShare: e.allot_share ?? null, subscriptionBegin: sub?.begin ?? null, subscriptionEnd: sub?.end ?? null,
      recordDate: e.record_date ?? null,
    }];
  });
}
