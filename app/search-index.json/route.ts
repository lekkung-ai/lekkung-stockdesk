import { buildSearchIndex } from '@/lib/searchIndexData';

// สร้างครั้งเดียวตอน build (ไฟล์ static ไม่ใช่ function)
export const dynamic = 'force-static';

export function GET() {
  return Response.json(buildSearchIndex());
}
