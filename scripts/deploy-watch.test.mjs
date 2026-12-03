import { describe, it, expect } from 'vitest';
import { evaluate } from './deploy-watch.mjs';

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 11, 3, 12, 0);
const c = (sha, state, agoH) => ({ sha: sha.padEnd(8, '0'), vercel: state ? { state, at: NOW - agoH * H } : null });

describe('deploy-watch evaluate', () => {
  it('healthy: latest success', () => {
    expect(evaluate([c('a', 'success', 1), c('b', 'success', 3)], NOW).ok).toBe(true);
  });
  it('latest failure/error → fail', () => {
    expect(evaluate([c('a', 'failure', 1), c('b', 'success', 5)], NOW).ok).toBe(false);
    expect(evaluate([c('a', 'error', 1), c('b', 'success', 5)], NOW).ok).toBe(false);
  });
  it('pending latest is not a failure; previous finished commit decides', () => {
    expect(evaluate([c('a', 'pending', 0), c('b', 'success', 2)], NOW).ok).toBe(true);
    expect(evaluate([c('a', null, 0), c('b', 'success', 2)], NOW).ok).toBe(true);
    const r = evaluate([c('a', 'pending', 0), c('b', 'failure', 2), c('c', 'success', 6)], NOW);
    expect(r.ok).toBe(false);
    expect(r.decided.sha.startsWith('b')).toBe(true);
  });
  it('no success within 30 h → fail even if nothing failed', () => {
    expect(evaluate([c('a', 'pending', 0), c('b', 'success', 31)], NOW).ok).toBe(false);
    expect(evaluate([c('a', 'success', 29)], NOW).ok).toBe(true);
  });
  it('no success at all → fail', () => {
    expect(evaluate([c('a', 'pending', 0)], NOW).ok).toBe(false);
    expect(evaluate([], NOW).ok).toBe(false);
  });
  it('failure then a newer success is fine (recovered)', () => {
    expect(evaluate([c('a', 'success', 1), c('b', 'failure', 4)], NOW).ok).toBe(true);
  });
});
