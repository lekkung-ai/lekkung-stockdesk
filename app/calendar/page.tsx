import rawCombined from '@/data/scans/combined.json';
import CalendarClient from './CalendarClient';

const raw = rawCombined as unknown as { ticker: string; price: number }[] | { generated_at?: string; data: { ticker: string; price: number }[] };

// หน้า static ○ — server ส่งแค่ราคาปิดต่อหุ้น (ปันผล % และตัวเลขเพิ่มทุน) กับวันที่ของราคานั้น
export default function CalendarPage() {
  const rows = Array.isArray(raw) ? raw : raw.data;
  return (
    <CalendarClient
      prices={Object.fromEntries(rows.map(c => [c.ticker, c.price]))}
      priceDate={Array.isArray(raw) ? null : raw.generated_at?.slice(0, 10) ?? null}
    />
  );
}
