// data/generated/sec_r59.json / sec_r246.json - every data/history/<date>/r59.json / r246.json
// plus the list of date folders (app/api/sec/r59, app/api/sec/r246, lib/secLatest).
import path from 'path';
import type { SecSnapshotSet } from '@/lib/secLatest';
import { asObject, objectField, readJsonFile } from './shared';

const cache = new Map<string, SecSnapshotSet>();

export function readSecSnapshots(kind: 'r59' | 'r246'): SecSnapshotSet {
  let s = cache.get(kind);
  if (!s) {
    const file = kind === 'r59'
      ? path.join(process.cwd(), 'data', 'generated', 'sec_r59.json')
      : path.join(process.cwd(), 'data', 'generated', 'sec_r246.json');
    const o = asObject(readJsonFile(file));
    const dirs = Array.isArray(o?.dirs) ? (o.dirs as unknown[]).filter((d): d is string => typeof d === 'string').sort() : [];
    s = { dirs, days: objectField(o, 'days') };
    cache.set(kind, s);
  }
  return s;
}
