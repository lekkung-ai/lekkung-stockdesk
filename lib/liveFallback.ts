/** ลิสต์สดของ /api/settrade ว่างทั้งหมดหรือไม่ และเพราะอะไร · null = มีรายการสดอย่างน้อย 1 ลิสต์ ให้ใช้ของสด */
export function liveFallback(lists: { items?: unknown; error?: string }[]): 'blocked' | 'market_not_open' | null {
  if (!lists.length || lists.some(r => Array.isArray(r.items) && r.items.length > 0)) return null;
  return lists.every(r => r.error === 'market_not_open') ? 'market_not_open' : 'blocked';
}
