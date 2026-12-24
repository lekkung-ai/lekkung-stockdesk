// server เท่านั้น: ตัดรายชื่อจาก combined + sector_map + stockNames ให้เหลือที่ช่องค้นหาแสดงจริง
import { ALL_SET_TICKERS, SECTOR_INFO } from './setTickers';
import { stockNames } from './stockNames';
import type { SearchIndex } from './searchIndex';

export function buildSearchIndex(): SearchIndex {
  return {
    tickers: ALL_SET_TICKERS,
    names: stockNames,
    sectors: Object.fromEntries(Object.entries(SECTOR_INFO).map(([t, i]) => [t, [i.sector, i.subsector]])),
  };
}
