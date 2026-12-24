// ไฟล์จาก pipeline — โหลดไม่ได้ = null (หน้า Settings บอกว่าโหลดไม่ได้ ไม่ใช่ "ไม่มีรายการ")
let raw: unknown = null;
try {
  raw = require('@/data/scans/universe_changes.json'); // eslint-disable-line @typescript-eslint/no-require-imports
} catch {
  raw = null;
}

const LISTS = ['new', 'delisted', 'possible_delisted', 'renamed', 'possible_rename', 'new_tickers', 'delisted_tickers'];

/** ต้องมีรายการอย่างน้อยหนึ่งชุด ไม่งั้นถือว่าอ่านไม่ได้ */
export function parseUniverseChanges<T>(value: unknown): T | null {
  return value && typeof value === 'object' && LISTS.some(k => Array.isArray((value as Record<string, unknown>)[k])) ? (value as T) : null;
}

export const universeChangesRaw = raw;
