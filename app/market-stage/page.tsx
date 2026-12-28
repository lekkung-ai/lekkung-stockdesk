import { Suspense } from 'react';
import { loadMarketStageRecent } from '@/lib/marketStageRecentData';
import { loadWeek52 } from '@/lib/week52Data';
import { loadWeeklyStages } from '@/lib/weeklyStageData';
import MarketStageClient from './MarketStageClient';

// หน้า static ○ — server ตัดข้อมูลแท็บ "เพิ่งเปลี่ยน" ตอน build (lib/marketStageRecentData.ts) แล้วส่งเฉพาะส่วนเล็ก ๆ ให้ client
export default function MarketStagePage() {
  return (
    <Suspense fallback={null}>
      <MarketStageClient recent={loadMarketStageRecent()} week52={loadWeek52()} weekly={loadWeeklyStages()} />
    </Suspense>
  );
}
