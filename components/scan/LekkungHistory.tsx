'use client';

import ScanHistoryView from '@/components/ScanHistoryView';
import { lekkungHistory } from '@/lib/scanHistoryData/lekkung';

export default function LekkungHistory({ initialTicker }: { initialTicker: string | null }) {
  return <ScanHistoryView data={lekkungHistory} initialTicker={initialTicker} />;
}
