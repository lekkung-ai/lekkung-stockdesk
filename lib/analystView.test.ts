import { describe, expect, it } from 'vitest';
import { buildAnalystData, sideOf } from './analystView';

const item = (t: string | string[], broker: string, rating: string | null, d: string, h = 10) => ({ tickers: [t].flat(), broker, rating, date: `${d}T${h}:00:00+07:00`, ts: Date.parse(`${d}T${h}:00:00+07:00`), url: 'https://x' });
const run = (items: unknown[]) => buildAnalystData({ generated_at: '2026-12-30T18:00:00+07:00', items }, new Map([['AAA', { price: 5, stage: 'Bull' }]]));

describe('analystView', () => {
  it.each([['HOLD (from BUY)', 'hold'], ['Gradual buying (Downgraded from Buy)', 'buy'], ['Underperform (Maintained)', 'sell'], ['TBUY', 'buy'], ['Trading Buy', 'buy'], ['TRADING (Maintain)', 'hold'], ['BBB-', null], ['Not Rated', null], ['Earning Result', null]])('%s → %s', (r, s) => expect(sideOf(r)).toBe(s));
  it('นับเรตติ้งล่าสุดโบรกละ 1 · ฉบับซ้ำวันเดียวกันไม่นับซ้ำ · เก่าเกิน 90 วันไม่นับ', () => {
    const r = run([item('AAA', 'X', 'BUY', '2026-12-20'), item('AAA', 'X', 'BUY', '2026-12-20', 11), item('AAA', 'Y', 'Neutral', '2026-12-01'), item('AAA', 'Z', 'SELL', '2026-08-01'), item(['AAA', 'BBB'], 'W', 'BUY', '2026-12-20')]).rows;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ticker: 'AAA', price: 5, buy: 1, hold: 1, sell: 0, latest: '2026-12-20' });
  });
  it('ปรับมุมมอง: จากคำของโบรก หรือเทียบรายงานก่อนหน้า', () => {
    const d = run([item('AAA', 'X', 'BUY', '2026-12-20'), item('AAA', 'X', 'Neutral', '2026-11-01'), item('AAA', 'Y', 'Outperform (Downgraded)', '2026-12-25'), item('AAA', 'Z', 'BUY (Maintain)', '2026-12-25'), item('AAA', 'Z', 'Neutral', '2026-11-01')]);
    expect(d.ups.map(x => [x.broker, x.from, x.to])).toEqual([['X', 'Neutral', 'BUY']]);
    expect(d.downs.map(x => x.broker)).toEqual(['Y']);
  });
  it('คำแนะนำเดิม: ใช้คำที่โบรกเขียน (from X) · ไม่รู้ = null', () => {
    const d = run([item('AAA', 'X', 'Buy (Upgrade from gradual buying)', '2026-12-20'), item('AAA', 'Y', 'BUY (Upgrade)', '2026-12-20')]);
    expect(d.ups.map(x => [x.broker, x.from, x.to])).toEqual([['X', 'gradual buying', 'Buy'], ['Y', null, 'BUY']]);
  });
  it('ไฟล์เสีย = ว่าง', () => expect(buildAnalystData(null, new Map()).rows).toEqual([]));
});
