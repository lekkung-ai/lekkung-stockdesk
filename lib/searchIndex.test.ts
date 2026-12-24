import { describe, expect, it, vi } from 'vitest';
import { fuzzySearch, loadSearchIndex, typedTicker } from './searchIndex';
import { buildSearchIndex } from './searchIndexData';
import { ALL_SET_TICKERS, SECTOR_INFO } from './setTickers';

describe('search index', () => {
  it('รายชื่อ/กลุ่มตรงกับต้นทาง', () => {
    const i = buildSearchIndex();
    expect(i.tickers).toEqual(ALL_SET_TICKERS);
    expect(i.sectors.KBANK).toEqual([SECTOR_INFO.KBANK.sector, SECTOR_INFO.KBANK.subsector]);
    expect(i.names.KBANK).toBeTruthy();
  });

  it('ขึ้นต้นก่อนมีข้างใน สูงสุด 8', () => {
    expect(fuzzySearch(['ABK', 'BK', 'BKI', 'XBK'], 'bk')).toEqual(['BK', 'BKI', 'ABK', 'XBK']);
    expect(fuzzySearch(ALL_SET_TICKERS, 'a').length).toBe(8);
  });

  it('โหลดไม่ได้: Enter ใช้คำที่พิมพ์เฉพาะที่หน้าตาเป็นชื่อหุ้น', () => {
    expect(typedTicker(' kbank ')).toBe('KBANK');
    for (const q of ['กสิกร', 'Bangkok Bank', '-', '']) expect(typedTicker(q)).toBeNull();
  });

  it('โหลดล้มแล้วลองใหม่ได้ สำเร็จแล้วไม่โหลดซ้ำ', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValue({ ok: true, json: async () => ({ tickers: [], names: {}, sectors: {} }) });
    await expect(loadSearchIndex(f as unknown as typeof fetch)).rejects.toThrow();
    await loadSearchIndex(f as unknown as typeof fetch);
    await loadSearchIndex(f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
