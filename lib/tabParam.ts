// ?tab=… ของหน้าที่มีแท็บ (Overview, /scanner) — ค่าที่ไม่รู้จัก / ไม่มี → แท็บเริ่มต้น (ไม่ throw)
export function tabFromParam<T extends string>(raw: string | null | undefined, allowed: readonly T[], fallback: T): T {
  return raw != null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/** ลิงก์ที่จำแท็บ: แท็บเริ่มต้นไม่ต้องมี ?tab (URL สะอาด) */
export function withTab(path: string, tab: string, fallback: string): string {
  return tab === fallback ? path : `${path}?tab=${encodeURIComponent(tab)}`;
}
