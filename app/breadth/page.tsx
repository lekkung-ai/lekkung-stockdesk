// /breadth — หน้า static (○): server อ่าน breadth / overview / market_stage ตอน build แล้วส่งเฉพาะตัวเลขสรุปให้ client
import path from 'path';
import { breadthConfig, breadthGeneratedAt, breadthRows, breadthUniverse, marketStage, setIndexBars } from '@/lib/breadthData';
import { tradableView } from '@/lib/breadthView';
import { isFund } from '@/lib/fundFilter';
import { DEFAULT_MIN_ADTV_MB } from '@/lib/liquidity';
import { readOverview } from '@/lib/overviewData';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { isObj } from '@/lib/quantScannerInputs';
import BreadthClient from './BreadthClient';

export default function BreadthPage() {
  const L = readOverview(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'overview.json'))).light;
  const stage = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage.json'));
  const ftd = L?.checks.find(c => c.key === 'ftd_or_breadth')?.value.last_ftd;
  return (
    <BreadthClient
      generatedAt={breadthGeneratedAt}
      rows={breadthRows}
      bars={setIndexBars}
      stage={marketStage}
      config={breadthConfig}
      universe={breadthUniverse.count}
      light={L && { color: L.color, nPass: L.nPass, nAll: L.checks.length, size: L.sizeLabel }}
      lastFtd={typeof ftd === 'string' ? ftd : null}
      tradable={tradableView(Array.isArray(stage) ? stage.filter(isObj) : [], DEFAULT_MIN_ADTV_MB, isFund)}
    />
  );
}
