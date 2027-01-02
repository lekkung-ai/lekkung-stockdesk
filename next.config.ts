import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // /sector-rotation (RRG) was replaced by /sector-flow
    // /scanner แยกเป็น 2 หน้า: ลิงก์เก่าที่เลือกสูตรคัดหุ้น → /scan-desk ปุ่มเดียวกัน (query เดิมส่งต่อไปเอง)
    // ?strategy=sepa|kell|rs7 และ ?filter=saved ยังเป็นของ /scanner
    const formula = '(?:th_[a-z0-9_]+|lekkung|lekkung_daytrade|breakout|ppbp|any|multi)';
    return [
      // หน้ากองทุน & REIT ถูกตัดออก (2026-12-29)
      { source: '/funds', destination: '/sector', permanent: false },
      { source: '/sector-rotation', destination: '/sector-flow', permanent: false },
      // หน้ารายการหุ้นที่เก็บไว้ถูกตัดออก → ตัวกรอง "หุ้นที่เก็บไว้" ของ /scanner
      { source: '/my-stocks', destination: '/scanner?filter=saved', permanent: false },
      // หน้าแยกของสูตร / กลยุทธ์ย้ายเข้าตารางใน /scanner และ /scan-desk (query เดิม เช่น ?adtv= ส่งต่อไปเอง) (ตรงกับ tableHref ใน lib/formulaTable.ts)
      { source: '/stage-analysis', destination: '/market-stage?tf=week', permanent: false },
      { source: '/sepa', destination: '/scanner?strategy=sepa&view=table', permanent: false },
      { source: '/kell', destination: '/scanner?strategy=kell&view=table', permanent: false },
      { source: '/oneil', destination: '/scanner?strategy=oneil&view=table', permanent: false },
      { source: '/breakout', destination: '/scan-desk?filter=breakout&view=table', permanent: false },
      { source: '/lekkung', destination: '/scan-desk?filter=lekkung&view=table', permanent: false },
      { source: '/lekkung-daytrade', destination: '/scan-desk?filter=lekkung_daytrade&view=table', permanent: false },
      { source: '/scanner', has: [{ type: 'query', key: 'filter', value: `(?:.*,)?${formula}(?:,.*)?` }], destination: '/scan-desk', permanent: false },
      { source: '/scanner', has: [{ type: 'query', key: 'strategy', value: '(?<filter>lekkung|breakout|ppbp)(?:,.*)?' }], destination: '/scan-desk?filter=:filter', permanent: false },
    ];
  },
  outputFileTracingIncludes: {
    // Every path a Route Handler reads via fs.readFileSync at request time
    // must be listed here, or Vercel's serverless bundle excludes it (only
    // files Next's build-time tracing can prove are needed get bundled) -
    // the file exists fine in the git repo and deploys, fs just can't see
    // it at runtime, silently falling back to an empty response with no
    // error surfaced anywhere. This is what happened to /earnings:
    // public/data/earnings/ was never added here when that route was built.
    // (It then sat under '/*' and put 5.3 MB into every function; only these two routes read it.)
    //
    // Bind each pattern to the routes that really read it, never history folders under '/*'.
    // Route keys are globs: '/stock/*' = /stock/[ticker] ('[' is a glob char).
    //
    // No route reads data/history/ or public/data/history/ at request time any more: a dynamic
    // path.join(cwd, 'data', 'history', date, file) made Turbopack trace the whole folder
    // (/stock/[ticker] 250.96 MB > Vercel's 250 MB, every deploy failed from 2026-12-01).
    // Routes read small summaries in data/generated/ instead (scripts/build-history-summary.mjs,
    // run by `npm run build`; readers in lib/historySummary/).
    // Check with `npm run check:fn-size` after `next build`.
    '/api/earnings': ['./public/data/earnings/earnings_feed.json'],
    '/api/f45/*': ['./public/data/earnings/earnings_feed.json'],
    '/stock/*': [
      // lib/listingStatusData.ts: universe_changes of every date + SET news of every date (summary)
      './data/generated/listing_status_inputs.json',
      './data/scans/universe_changes.json',
      // lib/stockStrategyPlanData.ts: แถวต่อหุ้นของไฟล์สแกน + รายชื่อสูตรคัดหุ้น (การ์ด แผนตามกลยุทธ์)
      './data/generated/stock_strategy_inputs.json',
      // lib/sepaChecklistData.ts / lib/kellChecklistData.ts อ่านตอน request (ไฟล์อาจยังไม่มี → การ์ดแบบเดิม)
      './data/scans/sepa_checklist.json',
      './data/scans/kell_checklist.json',
      // lib/stockInsightsData.ts อ่านตอน request (การ์ด ประวัติในสแกน / แรงเงิน ของหน้า /stock)
      './data/scans/scan_days.json',
      './data/scans/sepa_history.json',
      './data/scans/oliver_kell_history.json',
      './data/scans/breakout_history.json',
      './data/scans/lekkung_history.json',
      './data/scans/oneil_history.json',
      './data/scans/market_stage_transitions.json',
      './data/scans/report_card.json',
      './data/scans/nvdr.json',
      './data/scans/sector_rs_history.json',
      // lib/stockStrategyPlanData.ts overviewNPass(): ไฟวันนี้ (n_pass) ของ "ไม้ทดลอง" + ตารางผลตามไฟ
      './data/scans/overview.json',
      // lib/rsLineManifest.ts: รายชื่อหุ้นที่มีไฟล์ RS line (หน้าไม่ยิงขอไฟล์ของหุ้นที่ไม่มี → ไม่มี 404 ใน console)
      './data/generated/rs_line_tickers.json',
      // lib/timelineManifest.ts: รายชื่อหุ้นที่มีไฟล์ไทม์ไลน์ (หุ้นที่ไม่มี = ซ่อนส่วนนี้)
      './data/generated/timeline_tickers.json',
    ],
    // lib/listingStatusData.ts (same summary as /stock/*)
    '/api/listing-status': ['./data/generated/listing_status_inputs.json', './data/scans/universe_changes.json'],
    // app/api/history: copy of data/history/index.json
    '/api/history': ['./data/generated/history_index.json'],
    // every dated SEC snapshot (readStaticDay + lib/secLatest findLatestSecDay)
    '/api/sec/r59': ['./data/generated/sec_r59.json'],
    '/api/sec/r246': ['./data/generated/sec_r246.json'],
    // news: last 7 days (all sources) + last 60 days (SET only); research: last 7 days
    '/api/news/*': ['./data/generated/news_recent.json'],
    '/api/research/*': ['./data/generated/research_recent.json'],
  },
  // Safety net: keep both history folders out of every function. Plain globs only - Turbopack
  // applies these itself and never matched the old extglob '!(file)' patterns (on Linux either),
  // which is why /stock/[ticker] still carried the whole folder after 223f38e1.
  // The browser still fetches public/data/history/* as static files; that is not a function.
  outputFileTracingExcludes: {
    '/*': [
      './data/history/**',
      './public/data/history/**',
      // RS line ทั้ง universe (data_engine build_rs_line.py · หลาย MB) — ไม่มี function อ่าน: build แยกเป็น
      // public/generated/rs-line/<T>.json ให้ browser โหลดเป็นไฟล์ static · ตัวที่ trace data/scans ทั้งโฟลเดอร์ (/stock) ต้องไม่พาไป
      './data/scans/rs_line.json',
      './public/generated/**',
    ],
  },
};

export default nextConfig;
