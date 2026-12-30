import { expect, it } from 'vitest';
import { liveFallback } from './liveFallback';

const no = (error: string) => ({ items: [], error }), live = { items: [{ symbol: 'A' }] };
it('ใช้ค่าปิดตลาดแทนเมื่อว่างทั้ง 4 ลิสต์เท่านั้น', () => {
  expect(liveFallback([no('blocked'), no('blocked'), no('blocked'), no('blocked')])).toBe('blocked');
  expect(liveFallback([no('market_not_open'), no('market_not_open')])).toBe('market_not_open');
  expect(liveFallback([no('market_not_open'), no('blocked')])).toBe('blocked');
  expect(liveFallback([live, no('blocked')])).toBeNull();
  expect(liveFallback([{}, {}])).toBe('blocked');
  expect(liveFallback([])).toBeNull();
});
