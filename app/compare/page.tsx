// /compare — หน้า static: server รวมตัวเลขต่อหุ้นตอน build (ส่งเฉพาะช่องที่ใช้) · กราฟผลตอบแทนโหลดจาก /api/chart
import path from 'path';
import { Suspense } from 'react';
import { buildAnalystData } from '@/lib/analystView';
import { buildCompare } from '@/lib/compareStocks';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { displayGroup, getSectorForTicker } from '@/lib/sectorData';
import CompareClient from './CompareClient';

const scan = (f: string) => readJsonFile(path.join(process.cwd(), 'data', 'scans', f)) as Record<string, unknown> | null;

export default function ComparePage() {
  const stocks = buildCompare({
    stage: scan('market_stage.json'), combined: scan('combined.json')?.data, weinstein: scan('weinstein.json'), checklist: scan('sepa_checklist.json'), nvdr5: scan('nvdr.json')?.['5d'],
    analysts: buildAnalystData(scan('research_iaa.json'), new Map()).rows,
    groupOf: t => { const s = getSectorForTicker(t); return s ? displayGroup(s.sector, s.subsector) : null; },
  });
  const asOf = scan('overview.json')?.as_of;
  return (
    <Suspense>
      <CompareClient stocks={stocks} asOf={typeof asOf === 'string' ? asOf : null} />
    </Suspense>
  );
}
