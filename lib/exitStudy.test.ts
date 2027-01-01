import { expect, it } from 'vitest';
import { EXIT_STUDY, LIMIT_LABEL, pctText } from './exitStudy';

it('เส้นจำกัดขาดทุน: ชื่อตรงกับอัตราส่วน · ทุกสูตรขาดทุนหนักลดลง แต่กำไรเฉลี่ยลดลงด้วย', () => {
  expect(LIMIT_LABEL).toBe('จำกัดขาดทุน −7%');
  for (const s of EXIT_STUDY) {
    expect(s.limit.tail10Pct).toBeGreaterThan(s.none.tail10Pct);
    expect(s.limit.worstPct).toBeGreaterThan(s.none.worstPct);
    expect(s.limit.avgPct).toBeLessThan(s.none.avgPct);
  }
  expect([pctText(-8.62), pctText(0.71)]).toEqual(['−8.6%', '+0.7%']);
});
