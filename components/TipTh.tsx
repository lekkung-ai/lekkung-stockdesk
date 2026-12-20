'use client';

import { useEffect, useState, type ComponentProps, type KeyboardEvent } from 'react';

const TIP_W = 290;

/** หัวคอลัมน์ที่มีคำอธิบายลอย — วางเมาส์ / โฟกัส (แตะบนมือถือ) แล้วขึ้นกล่องข้อความ · กล่องตำแหน่ง fixed บีบให้อยู่ในจอเสมอ
 *  ใช้กับตารางที่หัวติดบน (sticky) ของ /sector: title="" ของเบราว์เซอร์ไม่ขึ้นบนมือถือและช้า */
export default function TipTh({ tip, align = 'right', onClick, children, className = '', ...rest }: ComponentProps<'th'> & { tip: string; align?: 'left' | 'right' }) {
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(TIP_W, vw - 16);
    const left = Math.max(8, Math.min(align === 'right' ? r.right - width : r.left, vw - width - 8));
    setPos({ left, top: r.bottom + 4, width });
  };

  // เลื่อนหน้า = ตำแหน่ง fixed เก่าแล้ว → ซ่อน
  useEffect(() => {
    if (!pos) return;
    const hide = () => setPos(null);
    document.addEventListener('scroll', hide, true);
    return () => document.removeEventListener('scroll', hide, true);
  }, [pos]);

  const onKey = (e: KeyboardEvent<HTMLTableCellElement>) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.currentTarget.click();
    }
  };

  return (
    <th
      {...rest}
      className={className}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKey}
      onMouseEnter={e => show(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onFocus={e => show(e.currentTarget)}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && (
        <span
          role="tooltip"
          className="pointer-events-none fixed z-50 whitespace-normal rounded-[10px] border border-white/15 bg-[#232838] px-2.5 py-2 text-left text-[13px] font-medium leading-normal text-white/80 shadow-[0_10px_24px_rgba(0,0,0,0.5)]"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
        >
          {tip}
        </span>
      )}
    </th>
  );
}
