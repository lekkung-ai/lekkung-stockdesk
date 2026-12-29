// ตัวเลขในเมนูซ้าย: นับฝั่ง server (app/layout.tsx) แล้วส่งเฉพาะตัวเลขให้ browser
// ห้าม import ไฟล์นี้ค่าจริงจาก 'use client' — จะพา combined.json เข้าทุกหน้าอีก (import type ได้)
import { scanData } from './scanData';
import { shownStage } from './stageConfirm';

export function navCounts() {
  return {
    uptrend: scanData.filter(s => { const st = shownStage(s); return st === 'Bull' || st === 'S.Bull'; }).length,
  };
}

export type NavCounts = ReturnType<typeof navCounts>;
