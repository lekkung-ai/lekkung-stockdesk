// ตัวอ่านไฟล์สแกนของ Quant Scanner (server เท่านั้น) — ใช้ร่วมกันที่ /scanner และ /market-stage แท็บ "เพิ่งเปลี่ยน"
// ทุกไฟล์เขียน path แบบ literal ทีละไฟล์: path.join(cwd, 'data', 'scans', 'x.json')
//   ห้ามส่งชื่อไฟล์เป็นตัวแปร (เช่น readJson(name)) — Turbopack จะลากทั้งโฟลเดอร์ data/scans (~15 MB) เข้า function
//   (/scanner เคยเป็น 21.9 MB · /market-stage 26.3 → 13.9 MB ตอนแก้เป็น literal)
// ไฟล์ไหนไม่มี / อ่านไม่ได้ → null แล้ว build ยังผ่าน · ห้ามแตะ data/history/
import fs from 'fs';
import path from 'path';
import { inputsFromRaw, isObj } from '@/lib/quantScannerInputs';
import { isFundTicker, tickerToSector } from '@/lib/sectorData';
import type { QsInputs } from '@/lib/quantScanner';

export function readJsonFile(full: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

/** แถวดิบ 8 ไฟล์ → QsInputs (กฎป้ายอยู่ใน lib/quantScanner ชุดเดียว) */
export function loadQsInputs(): QsInputs {
  const cwd = process.cwd();
  const rs7 = readJsonFile(path.join(cwd, 'data', 'scans', 'rs7.json'));
  return inputsFromRaw({
    combined: readJsonFile(path.join(cwd, 'data', 'scans', 'combined.json')),
    marketStage: readJsonFile(path.join(cwd, 'data', 'scans', 'market_stage.json')),
    sepa: readJsonFile(path.join(cwd, 'data', 'scans', 'sepa.json')),
    kell: readJsonFile(path.join(cwd, 'data', 'scans', 'oliver_kell.json')),
    rs7Stocks: isObj(rs7) ? rs7.stocks : null,
    breakout: readJsonFile(path.join(cwd, 'data', 'scans', 'breakout.json')),
    lekkung: readJsonFile(path.join(cwd, 'data', 'scans', 'lekkung.json')),
    ppbp: readJsonFile(path.join(cwd, 'data', 'scans', 'ppbp.json')),
  }, { isFund: isFundTicker, subsectorOf: t => tickerToSector[t]?.subsector || null });
}
