// รายงาน 59-2 / 246-2: คีย์กันซ้ำของแถว + ชื่อหุ้นจากช่องบริษัท (app/api/sec/r59, r246)
// เดิมใช้ลิงก์เอกสารของ ก.ล.ต. (batchNo+transId) / หมายเลขรายงาน — แหล่งใหม่ (RYT9 + ข่าว SET ตั้งแต่ 11 พ.ย. 2569)
// ไม่มีทั้งคู่ → คีย์ = หุ้น + คน + วันที่ทำรายการ + จำนวน + ราคา + ลำดับแถว (แถวเหมือนกันทุกช่องในวันเดียวกัน
// เป็นคนละรายการจริง เช่น ซื้อ 2 ไม้ราคาเดียวกัน · คู่สมรสรายงานซ้ำ → นับลำดับ ไม่ยุบ)

/** 'แอสเซทไวส์ จำกัด (มหาชน) บมจ.(ASW)' / 'บริษัท ... (ASW)' / 'ASW' → 'ASW' · ไม่มีชื่อหุ้น → null */
export function secTicker(company: string | undefined): string | null {
  const s = (company ?? '').trim();
  const m = s.match(/\(([A-Z][A-Z0-9&.-]{0,11})\)\s*$/);
  if (m) return m[1];
  return /^[A-Z][A-Z0-9&.-]{0,11}$/.test(s) ? s : null;
}

const norm = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/**
 * rows ต้องมี __publishISO · keyParts = ส่วนของคีย์ (หุ้น, คน, วันที่, จำนวน, ราคา)
 * ภายในวันเดียวกัน แถวที่ส่วนคีย์ซ้ำกันได้ลำดับ #0, #1, … · ข้ามวัน คีย์เดียวกัน = รายการเดียวกัน → เก็บวันเผยแพร่ใหม่สุด
 */
export function dedupeSecRows<T extends Record<string, string>>(rows: T[], keyParts: (r: T) => (string | undefined)[]): T[] {
  const seen = new Map<string, number>();
  const byKey = new Map<string, T>();
  for (const row of rows) {
    const base = keyParts(row).map(norm).join('|');
    const dayBase = `${row['__publishISO']}|${base}`;
    const n = seen.get(dayBase) ?? 0;
    seen.set(dayBase, n + 1);
    const key = `${base}#${n}`;
    const existing = byKey.get(key);
    if (!existing || row['__publishISO'] > existing['__publishISO']) byKey.set(key, row);
  }
  return [...byKey.values()];
}
