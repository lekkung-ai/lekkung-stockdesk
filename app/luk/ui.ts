import { formatShortThaiDate } from '@/lib/utils';

// สีและกล่องที่ใช้ร่วมกันในหน้า /luk
export const CARD = 'bg-[#13161e] border border-white/[0.07] rounded-xl';
export const MUTED = 'text-[#a3acbb]';
export const SOFT = 'text-[#c3cad5]';
export const GOOD = 'text-[#6fd49a]';
export const BAD = 'text-[#f2a07b]';
export const WARN = 'text-[#f9b64a]';
export const PRICE = 'text-[#7dd3fc]';
export const LINK = 'text-[#7cb8f7] hover:underline';
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cb8f7]';
export const H2 = 'text-[20px] md:text-[22px] font-bold text-white';

export const signColor = (x: number | null): string => (x == null || x === 0 ? SOFT : x > 0 ? GOOD : BAD);
/** 28 ธ.ค. 2569 */
export const thaiDate = (iso: string): string => `${formatShortThaiDate(iso)} ${Number(iso.slice(0, 4)) + 543}`;
export const stockHref = (symbol: string): string => `/stock/${encodeURIComponent(symbol)}`;
