import { describe, expect, it } from 'vitest';
import type { ScanStock } from './scanPages';
import { canSort, isDefaultSort, naturalDir, nextSort, SORT_KEYS, sortOptions, sortRows, sortValue } from './scanSort';
import { fitSort, viewFromUrl, viewToQuery } from './scannerView';

const stock = (ticker: string, o: Partial<ScanStock> = {}) => ({ ticker, keys: ['lekkung'], fresh: [], cross: [], chips: [], rs: null, adtv: 10, chg: null, price: null, stage: null, subsector: null, first: {}, ...o }) as unknown as ScanStock;
const rows = [
  stock('BBB', { keys: ['lekkung', 'breakout'], rs: 50, adtv: 20, chg: 1, price: 11, first: { lekkung: 10 } }),
  stock('CCC', { rs: null, adtv: null, chg: null, price: null }),
  stock('AAA', { rs: 90, adtv: 5, chg: -2, price: 9, first: { lekkung: 10 } }),
  stock('DDD', { rs: 50, adtv: 30, chg: 3, price: 12, first: { lekkung: 8 } }),
];
const order = (sort: (typeof SORT_KEYS)[number], dir: 'asc' | 'desc', page: 'desk' | 'scanner' = 'desk') =>
  sortRows(rows, { sort, dir }, (r, i) => sortValue(page, 'lekkung', sort, r, i, { price: r.price, chg: r.chg })).map(r => r.ticker[0]).join('');

describe('การเรียง', () => {
  it('ทุกตัวเลือก 2 ทิศ · ค่าว่างท้ายเสมอ · ค่าเท่ากันคงลำดับเริ่มต้น', () => {
    expect([order('chg', 'desc'), order('chg', 'asc')]).toEqual(['DBAC', 'ABDC']);
    expect([order('rs', 'desc'), order('rs', 'asc')]).toEqual(['ABDC', 'BDAC']);
    expect([order('adtv', 'desc'), order('adtv', 'asc')]).toEqual(['DBAC', 'ABDC']);
    expect([order('first', 'desc'), order('first', 'asc')]).toEqual(['DBAC', 'ABDC']);
    expect([order('name', 'asc'), order('name', 'desc')]).toEqual(['ABCD', 'DCBA']);
    expect([order('count', 'desc'), order('count', 'asc')]).toEqual(['BCAD', 'CADB']);
    expect([order('count', 'desc', 'scanner'), order('count', 'asc', 'scanner')]).toEqual(['BCAD', 'DACB']);
  });
  it('ค่าเริ่มต้น = รายการเดิม', () => expect(sortRows(rows, { sort: 'count', dir: 'desc' }, () => 0)).toBe(rows));
  it('กดซ้ำสลับทิศ', () => {
    expect(nextSort({ sort: 'count', dir: 'desc' }, 'rs')).toEqual({ sort: 'rs', dir: 'desc' });
    expect(nextSort({ sort: 'rs', dir: 'desc' }, 'rs')).toEqual({ sort: 'rs', dir: 'asc' });
    expect(nextSort({ sort: 'rs', dir: 'asc' }, 'name')).toEqual({ sort: 'name', dir: 'asc' });
  });
  it('% จากวันแรกมีเฉพาะเมื่อสูตรที่เลือกมีข้อมูล', () => {
    expect(sortOptions(rows, 'lekkung')).toContain('first');
    expect(sortOptions(rows, 'any')).not.toContain('first');
  });
});

describe('การเรียงใน URL', () => {
  const read = (q: string, page: 'desk' | 'scanner' = 'desk') => viewFromUrl(page, new URLSearchParams(q), rows, ['lekkung', 'breakout']);
  it('ไป-กลับทุกตัว', () => {
    for (const id of ['lekkung', 'lekkung_daytrade', 'breakout']) for (const sort of SORT_KEYS.filter(k => canSort(k, rows, id))) for (const dir of ['asc', 'desc'] as const) {
      const v = { ...viewFromUrl('desk', new URLSearchParams(`filter=${id}`), rows, [id]), sort, dir };
      const q = viewToQuery('desk', v);
      expect(viewFromUrl('desk', new URLSearchParams(q), rows, [id])).toEqual(v);
      expect(q.includes('sort=')).toBe(!isDefaultSort(v));
      expect(q.includes('dir=')).toBe(!isDefaultSort(v) && dir !== naturalDir(sort));
    }
  });
  it('คีย์เรียงของแต่ละสูตร: ทุกคีย์ใช้ได้อย่างน้อย 1 สูตร · ของสูตรอื่น = ค่าเริ่มต้น', () => {
    for (const k of SORT_KEYS.filter(k => k !== 'first')) expect(canSort(k, rows, 'lekkung') || canSort(k, rows, 'lekkung_daytrade') || canSort(k, rows, 'breakout') || canSort(k, rows, 'sepa') || canSort(k, rows, 'kell') || canSort(k, rows, 'oneil'), k).toBe(true);
    expect(isDefaultSort(read('filter=lekkung&sort=vol'))).toBe(true);
    expect(isDefaultSort(read('filter=breakout&sort=tech'))).toBe(true);
    expect(viewFromUrl('desk', new URLSearchParams('filter=lekkung_daytrade'), rows, ['lekkung_daytrade'])).toMatchObject({ sort: 'chg', dir: 'desc' });
    for (const k of ['vol', 'relvol', 'tech', 'days'] as const) expect(sortOptions(rows, 'lekkung_daytrade')).toContain(k);
    // Breakout: เริ่มที่ % To Break น้อย→มาก (ทิศเริ่มต้นต่อสูตร)
    expect(read('filter=breakout')).toMatchObject({ sort: 'tobreak', dir: 'asc' });
    expect(viewToQuery('desk', { ...read('filter=breakout'), dir: 'desc' })).toContain('sort=tobreak&dir=desc');
    for (const k of ['tobreak', 'boxwidth', 'days'] as const) expect(sortOptions(rows, 'breakout')).toContain(k);
    // ตารางใน /scanner: Kell เริ่มที่ระยะห่าง EMA10 น้อย→มาก · CAN SLIM เริ่มที่ RS มาก→น้อย · ไม่มี "ค่าเริ่มต้น (จำนวน)"
    expect(viewFromUrl('scanner', new URLSearchParams('strategy=kell'), rows, ['kell'])).toMatchObject({ sort: 'dist', dir: 'asc' });
    expect(viewFromUrl('scanner', new URLSearchParams('strategy=oneil'), rows, ['oneil'])).toMatchObject({ sort: 'rs', dir: 'desc' });
    expect(viewFromUrl('scanner', new URLSearchParams('strategy=kell&sort=count'), rows, ['kell'])).toMatchObject({ sort: 'dist' });
    expect(sortOptions(rows, 'kell')).not.toContain('count');
    expect(viewFromUrl('scanner', new URLSearchParams('strategy=sepa'), rows, ['sepa'])).toMatchObject({ sort: 'rs', dir: 'desc' });
  });
  it('ค่าที่ไม่รู้จัก = ค่าเริ่มต้น', () => {
    for (const q of ['sort=zzz', 'sort=zzz&dir=asc', 'dir=asc', 'sort=first', 'filter=any&sort=first']) expect(isDefaultSort(read(q))).toBe(true);
    expect(read('sort=rs&dir=up')).toMatchObject({ sort: 'rs', dir: 'desc' });
  });
  it('เปลี่ยนไปสูตรที่ไม่มีข้อมูลวันแรก → ค่าเริ่มต้น', () => {
    const v = read('filter=lekkung&sort=first');
    expect(fitSort(v, rows)).toBe(v);
    expect(isDefaultSort(fitSort({ ...v, sel: 'breakout' }, rows))).toBe(true);
  });
});
