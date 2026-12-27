// ตัวเลขในเมนูซ้าย: นับฝั่ง server (app/layout.tsx) แล้วส่งเฉพาะตัวเลขให้ browser
// ห้าม import ไฟล์นี้ค่าจริงจาก 'use client' — จะพา combined.json + sector_map.json เข้าทุกหน้าอีก (import type ได้)
import { scanData } from './scanData';
import { fundTickers } from './sectorData';
import { shownStage } from './stageConfirm';

export function navCounts() {
  return {
    sepa: scanData.filter(s => s.sepa).length,
    kell: scanData.filter(s => s.kell).length,
    uptrend: scanData.filter(s => { const st = shownStage(s); return st === 'Bull' || st === 'S.Bull'; }).length,
    breakout: scanData.filter(s => s.breakout).length,
    oneil: scanData.filter(s => s.oneil).length,
    weinstein: scanData.filter(s => (s as { weinstein?: boolean }).weinstein).length,
    funds: fundTickers('SET').length,
  };
}

export type NavCounts = ReturnType<typeof navCounts>;
