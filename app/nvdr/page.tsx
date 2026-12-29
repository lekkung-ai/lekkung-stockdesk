// /nvdr — หน้า static (○): server อ่าน nvdr.json ตอน build รวมยอดตามกลุ่ม แล้วส่งเฉพาะตัวเลขให้ client
import path from 'path';
import { Suspense } from 'react';
import { buildNvdrView } from '@/lib/nvdrFlow';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { isObj } from '@/lib/quantScannerInputs';
import { getSectorForTicker } from '@/lib/sectorData';
import NvdrClient, { NvdrBody } from './NvdrClient';

export default function NvdrPage() {
  const raw = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'nvdr.json'));
  const view = buildNvdrView(isObj(raw) ? raw : null, s => getSectorForTicker(s)?.sector ?? null);
  return (
    <Suspense fallback={<NvdrBody view={view} days={1} />}>
      <NvdrClient view={view} />
    </Suspense>
  );
}
