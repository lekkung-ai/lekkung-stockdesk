/** "12.3%" หรือ 12.3 → 12.3 */
export function pct(v: unknown): number {
  return typeof v === 'string' ? parseFloat(v.replace('%', '')) : (v as number);
}
