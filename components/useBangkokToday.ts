'use client';

import { useSyncExternalStore } from 'react';
import { bangkokDateKey } from '@/lib/utils';

// หน้า static: ตอน server / hydrate ใช้วันของข้อมูลไว้ก่อน แล้วค่อยเป็นวันจริง (กัน hydration mismatch) · กลับมาที่แท็บข้ามวัน = อ่านใหม่
const watch = (cb: () => void) => {
  document.addEventListener('visibilitychange', cb);
  window.addEventListener('focus', cb);
  return () => { document.removeEventListener('visibilitychange', cb); window.removeEventListener('focus', cb); };
};
export function useBangkokToday(dataDate: string): string {
  return useSyncExternalStore(watch, () => bangkokDateKey(), () => dataDate);
}
