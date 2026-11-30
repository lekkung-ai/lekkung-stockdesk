'use client';

// ส่งข้อมูลจริง (config เกณฑ์ + ผลย้อนหลัง) จาก server layout ของ /knowledge ไปให้หน้า client โดยไม่แตะโค้ดแท็บเดิม
import { createContext, useContext, type ReactNode } from 'react';
import { EMPTY_KB, type KbData } from '@/lib/knowledge/rsKb';

const Ctx = createContext<KbData>(EMPTY_KB);

export default function KbDataProvider({ value, children }: { value: KbData; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useKbData = (): KbData => useContext(Ctx);
