import { describe, expect, it } from 'vitest';
import { parseAdtv, parseStages } from './scannerQuery';

describe('parseAdtv / parseStages', () => {
  it('adtv: 0|2|5|10 เท่านั้น', () => {
    expect(parseAdtv('0', 5)).toBe(0);
    expect(parseAdtv('10', 5)).toBe(10);
    expect(parseAdtv('3', 5)).toBe(5);
    expect(parseAdtv('abc', 5)).toBe(5);
    expect(parseAdtv(null, 5)).toBe(5);
  });
  it('stage=all → ว่าง · อย่างอื่น → ขาขึ้นเริ่มต้น', () => {
    expect(parseStages('all').size).toBe(0);
    expect([...parseStages(null)]).toEqual(['S.Bull', 'Bull', 'Accumulation']);
    expect(parseStages('x').size).toBe(3);
  });
});
