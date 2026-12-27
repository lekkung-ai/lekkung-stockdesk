'use client';

import ScanHistoryView from '@/components/ScanHistoryView';
import { lekkungDaytradeHistory } from '@/lib/scanHistoryData/lekkungDaytrade';

export default function DaytradeHistory({ initialTicker }: { initialTicker: string | null }) {
  return <ScanHistoryView data={lekkungDaytradeHistory} initialTicker={initialTicker} />;
}
