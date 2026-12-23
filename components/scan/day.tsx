'use client';

// คำว่า "วันนี้" ของทั้ง 2 หน้า — หน้าเป็น static จึงเทียบวันที่ในเบราว์เซอร์ (ตอน server / hydrate เขียนวันที่จริงไว้ก่อน)
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import { bkkToday, dated, dayLabel } from '@/lib/dataDay';

const Day = createContext<string | null>(null);
export const DayProvider = Day.Provider;

/** เปิดหน้าค้างข้ามวันแล้วกลับมาที่แท็บ → อ่านวันใหม่ */
const watch = (cb: () => void) => {
  document.addEventListener('visibilitychange', cb);
  window.addEventListener('focus', cb);
  return () => { document.removeEventListener('visibilitychange', cb); window.removeEventListener('focus', cb); };
};
export function useDayLabel(dataDate: string | null): string | null {
  const today = useSyncExternalStore(watch, () => bkkToday(Date.now()), () => '');
  return dayLabel(dataDate, today);
}

export function useDated(): (text: string) => string {
  const day = useContext(Day);
  return useCallback((text: string) => dated(text, day), [day]);
}
