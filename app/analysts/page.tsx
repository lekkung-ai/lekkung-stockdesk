// /analysts — หน้า static: server รวมเรตติ้งโบรกตอน build แล้วส่งเฉพาะผลให้ client
import path from 'path';
import { buildAnalystData } from '@/lib/analystView';
import { readJsonFile } from '@/lib/quantScannerFiles';
import { shownStage, type StageConfirmFields } from '@/lib/stageConfirm';
import AnalystsClient from './AnalystsClient';

export default function AnalystsPage() {
  const stage = readJsonFile(path.join(process.cwd(), 'data', 'scans', 'market_stage.json'));
  const rows = (Array.isArray(stage) ? stage : []) as (StageConfirmFields & { Ticker: string; Price?: number })[];
  const facts = new Map(rows.map(r => [r.Ticker, { price: typeof r.Price === 'number' ? r.Price : null, stage: shownStage(r) }]));
  return <AnalystsClient data={buildAnalystData(readJsonFile(path.join(process.cwd(), 'data', 'scans', 'research_iaa.json')), facts)} />;
}
