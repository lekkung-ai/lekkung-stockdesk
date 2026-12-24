// localStorage / sessionStorage ที่ไม่ทำให้เว็บพัง: เบราว์เซอร์ปิดการเก็บข้อมูล (หรือเต็ม) แค่การเรียกก็ throw ได้
// อ่านไม่ได้ = null (ผู้เรียกใช้ค่าเริ่มต้น) · เขียนไม่ได้ = จำไว้เฉพาะรอบที่เปิดอยู่ แล้วคืน false
type Kind = 'localStorage' | 'sessionStorage';

const unsaved = new Map<string, string>();

export function readStore(key: string, kind: Kind = 'localStorage'): string | null {
  const held = unsaved.get(`${kind}:${key}`);
  if (held !== undefined) return held;
  try {
    return window[kind].getItem(key);
  } catch {
    return null;
  }
}

export function writeStore(key: string, value: string, kind: Kind = 'localStorage'): boolean {
  try {
    window[kind].setItem(key, value);
    unsaved.delete(`${kind}:${key}`);
    return true;
  } catch {
    unsaved.set(`${kind}:${key}`, value);
    return false;
  }
}
