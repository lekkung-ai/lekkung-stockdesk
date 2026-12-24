// Shared localStorage-backed "My Stocks" ticker list - used by the My
// Stocks page itself and anywhere else that needs to know which tickers the
// user holds (e.g. the calendar's "stocks you hold" filter/warning banner).
import { readStore, writeStore } from './safeStorage';

const STORAGE_KEY = 'mystocks:symbols';
/** ยิงเมื่อเก็บรายการลงเบราว์เซอร์ไม่ได้ (components/StorageNotice.tsx) */
export const UNSAVED_EVENT = 'mystocks-unsaved';

export function loadMyStockSymbols(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = readStore(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

export function saveMyStockSymbols(symbols: string[]): void {
  if (typeof window === 'undefined') return;
  // ไม่เปลี่ยน = ไม่ต้องเขียน (หน้า My Stocks บันทึกซ้ำตอนเปิด จะได้ไม่ขึ้นคำเตือนทั้งที่ผู้ใช้ยังไม่ได้ทำอะไร)
  if (JSON.stringify(symbols) === JSON.stringify(loadMyStockSymbols())) return;
  if (!writeStore(STORAGE_KEY, JSON.stringify(symbols))) window.dispatchEvent(new Event(UNSAVED_EVENT));
  window.dispatchEvent(new Event('mystocks-updated'));
}

export function isMyStock(ticker: string): boolean {
  if (typeof window === 'undefined') return false;
  return loadMyStockSymbols().includes(ticker.toUpperCase());
}

export function addMyStockSymbol(ticker: string): void {
  if (typeof window === 'undefined') return;
  const sym = ticker.trim().toUpperCase();
  if (!sym) return;
  const current = loadMyStockSymbols();
  if (!current.includes(sym)) {
    saveMyStockSymbols([...current, sym]);
  }
}

export function removeMyStockSymbol(ticker: string): void {
  if (typeof window === 'undefined') return;
  const sym = ticker.trim().toUpperCase();
  if (!sym) return;
  const current = loadMyStockSymbols();
  if (current.includes(sym)) {
    saveMyStockSymbols(current.filter(t => t !== sym));
  }
}

export function toggleMyStockSymbol(ticker: string): boolean {
  if (isMyStock(ticker)) {
    removeMyStockSymbol(ticker);
    return false;
  } else {
    addMyStockSymbol(ticker);
    return true;
  }
}
