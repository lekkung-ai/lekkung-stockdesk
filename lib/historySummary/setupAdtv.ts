// data/generated/setup_adtv.json — ADTV ณ วันแรกที่ติดสแกน ของไม้ที่ปิดแล้ว (scripts/setup-adtv.mjs) · ไม่มีไฟล์ = {}
import path from 'path';
import type { SetupAdtv } from '../reportCardLiquid';
import { asObject, objectField, readJsonFile } from './shared';

export function readSetupAdtv(): Record<string, SetupAdtv> {
  const raw = asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'setup_adtv.json')));
  return Object.fromEntries(Object.entries(objectField(raw, 'scans')).map(([id, v]) => [id,
    Object.fromEntries(Object.entries(asObject(v) ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])))]));
}
