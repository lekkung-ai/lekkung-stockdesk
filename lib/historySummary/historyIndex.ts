// data/generated/history_index.json - copy of data/history/index.json (app/api/history, lib/newSepaTickers).
import path from 'path';
import { readJsonFile } from './shared';

export function readHistoryIndex(): string[] {
  const v = readJsonFile(path.join(process.cwd(), 'data', 'generated', 'history_index.json'));
  return Array.isArray(v) ? v.filter((d): d is string => typeof d === 'string') : [];
}
