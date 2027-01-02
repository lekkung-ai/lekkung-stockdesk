// /backtest — หน้า static: browser โหลดราคาจาก /api/chart แล้วคำนวณเอง (lib/backtest.ts)
import { Suspense } from 'react';
import BacktestClient from './BacktestClient';

export default function BacktestPage() {
  return (
    <Suspense>
      <BacktestClient />
    </Suspense>
  );
}
