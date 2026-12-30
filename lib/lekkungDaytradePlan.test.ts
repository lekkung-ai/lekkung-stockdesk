import { describe, expect, it } from 'vitest';
import type { DtRow } from './dailyReport';
import { dtPlanOf } from './lekkungDaytradeColumns';

const row = (o = {}) => ({ close: 9.8, trigger: 9.82, trigger_kind: 'high_day', stop: 9.44, stop_kind: 'prev_close', min_vol_1030: 1.5e6, price_stale: false, ...o }) as DtRow;

describe('จุดเข้า / ออกของ Lekkung Daytrade (ย้ายจากแผนพรุ่งนี้)', () => {
  it('ราคาพร้อมที่มา + วอลุ่มถึง 10:30', () => {
    expect(dtPlanOf(row())).toEqual({ entry: 9.82, entryKind: 'High วัน', stop: 9.44, stopKind: 'ปิดวันก่อน', vol1030: 1.5 });
    expect(dtPlanOf(row({ stop: 9.38, stop_kind: 'low' }))!.stopKind).toBe('Low วัน');
  });
  it('ไม่มีจุดเข้าที่สูงกว่าราคาปิด / ราคาค้าง = ไม่แสดง', () => {
    expect([dtPlanOf(row({ trigger: null })), dtPlanOf(row({ trigger: 9.8 })), dtPlanOf(row({ price_stale: true }))]).toEqual([null, null, null]);
  });
});
