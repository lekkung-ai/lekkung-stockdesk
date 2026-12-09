import { describe, expect, it } from 'vitest';
import { tabFromParam, withTab } from './tabParam';

describe('tabFromParam', () => {
  const T = ['main', 'daily'] as const;
  it('รู้จัก → ใช้ค่านั้น', () => expect(tabFromParam('daily', T, 'main')).toBe('daily'));
  it('ไม่มี / ผิด / ว่าง → แท็บเริ่มต้น', () => {
    expect(tabFromParam(null, T, 'main')).toBe('main');
    expect(tabFromParam(undefined, T, 'main')).toBe('main');
    expect(tabFromParam('x', T, 'main')).toBe('main');
    expect(tabFromParam('', T, 'main')).toBe('main');
  });
  it('scanner: today / near / watch / all', () => {
    const S = ['today', 'near', 'watch', 'all'] as const;
    expect(tabFromParam('all', S, 'today')).toBe('all');
    expect(tabFromParam('Daily', S, 'today')).toBe('today');
  });
});
describe('withTab', () => {
  it('แท็บเริ่มต้นไม่ใส่ query', () => expect(withTab('/', 'main', 'main')).toBe('/'));
  it('แท็บอื่นใส่ ?tab=', () => expect(withTab('/', 'daily', 'main')).toBe('/?tab=daily'));
});
