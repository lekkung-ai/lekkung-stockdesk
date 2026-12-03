#!/usr/bin/env node
// Counts the dynamic (ƒ) routes in a saved `next build` log and fails when there are more than MAX.
// Each ƒ route can become its own Vercel function (Hobby: 12 per deploy after grouping, size 250 MB each),
// so the count must not grow by accident.
//   npm run build | tee build.log && node scripts/check-route-count.mjs build.log
import fs from 'node:fs';

export const MAX_DYNAMIC_ROUTES = 43;

/** Number of "ƒ /route" lines in a next build route table (ANSI colours stripped; the legend line "ƒ  (Dynamic)" is not a route). */
export function countDynamicRoutes(log) {
  const plain = log.replace(/\u001b\[[0-9;]*m/g, '');
  return plain.split('\n').filter(l => /^[\s│├└┌─]*ƒ\s+\//.test(l)).length;
}

const file = process.argv[2];
if (file) {
  const n = countDynamicRoutes(fs.readFileSync(file, 'utf-8'));
  console.log(`dynamic (ƒ) routes: ${n} (max ${MAX_DYNAMIC_ROUTES})`);
  if (n === 0) {
    console.error('check-route-count: found no ƒ routes - is this a next build log?');
    process.exit(2);
  }
  if (n > MAX_DYNAMIC_ROUTES) {
    console.error(`check-route-count FAIL: ${n} > ${MAX_DYNAMIC_ROUTES}`);
    process.exit(1);
  }
}
