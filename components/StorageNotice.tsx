'use client';

import { useEffect, useState } from 'react';
import { UNSAVED_EVENT } from '@/lib/myStocks';

/** บอกสั้นๆ เมื่อกดเก็บ My Stocks แล้วเบราว์เซอร์ไม่ยอมให้เก็บ (รายการยังอยู่จนกว่าจะปิดหน้า) */
export default function StorageNotice() {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const show = () => setShown(n => n + 1);
    window.addEventListener(UNSAVED_EVENT, show);
    return () => window.removeEventListener(UNSAVED_EVENT, show);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(0), 5000);
    return () => clearTimeout(t);
  }, [shown]);
  if (!shown) return null;
  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-4 z-50 whitespace-nowrap rounded-lg border border-[#EF9F27]/50 bg-[#13161e] px-4 py-2 text-[13px] text-[#EF9F27] shadow-lg">
      เบราว์เซอร์นี้เก็บรายการไม่ได้
    </div>
  );
}
