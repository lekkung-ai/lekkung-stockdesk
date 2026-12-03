import { readHistoryIndex } from '@/lib/historySummary/historyIndex';

// data/history/index.json, copied into the build-time summary data/generated/history_index.json
// (no request-time reads under data/history/ - see lib/historySummary/).
export async function GET() {
  const dates = readHistoryIndex();
  if (dates.length === 0) return Response.json({ dates: [] });
  return Response.json(
    { dates: [...dates].sort().reverse() },
    { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=60' } }
  );
}
