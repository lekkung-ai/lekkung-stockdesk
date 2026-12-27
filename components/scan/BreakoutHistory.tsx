'use client';

import ScanHistoryView from '@/components/ScanHistoryView';
import { breakoutHistory } from '@/lib/scanHistoryData/breakout';

export default function BreakoutHistory({ initialTicker }: { initialTicker: string | null }) {
  return <ScanHistoryView data={breakoutHistory} initialTicker={initialTicker} />;
}
