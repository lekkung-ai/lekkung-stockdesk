// Report Card 7 สูตรใหม่ (28 ธ.ค. 2026): กติกา VCP ตรงกันทั้ง Python/TypeScript · ข้อความเมื่อผลน้อย / ยังไม่มีผล
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ScanTopNotes from '@/components/reportCard/ScanTopNotes';
import { SCAN_ROUTE_MAP } from '@/components/reportCard/scanRoutes';
import { RC_HREF } from '@/components/scan/links';
import { RC_KEY, rcExtrasFromRaw } from './quantScannerInputs';
import { SCAN_COLORS, SCAN_DESC, SCAN_LABELS, SCAN_ORDER, type ScanReport } from './reportCard';
import { loadScanPage } from './scanPagesData';
import { rcView } from './scanRc';
import { isVcpRow } from './strategyPage';

const scan = (x: Partial<ScanReport>) => ({ total_picks: 0, horizons: {}, setup_summary: { n_closed: 0, n_open: 3 }, scan_range: { first_date: '2026-12-21', last_date: '2026-12-25', n_days: 5 }, ...x }) as unknown as ScanReport;
const html = (key: string, x: Partial<ScanReport>) => renderToStaticMarkup(<ScanTopNotes scanKey={key} scan={scan(x)} />).replace(/<!-- -->/g, '');

describe('Report Card สูตรใหม่', () => {
  it('รายชื่อ VCP: Python = TypeScript (ไฟล์จริงวันล่าสุด)', () => {
    const day = readdirSync('data/history').filter(d => /^\d{4}-/.test(d)).sort().at(-1)!, file = `data/history/${day}/sepa.json`;
    const rows = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>[];
    const ts = rows.filter(isVcpRow).map(r => r.Ticker as string).sort();
    const code = "import sys,json; sys.path.insert(0,'scripts'); import calculate_report_card as m; print(json.dumps(sorted(r['Ticker'] for r in json.load(open(sys.argv[1],encoding='utf-8')) if m.is_vcp_row(r))))";
    const py = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-X', 'utf8', '-c', code, file], { encoding: 'utf8' }));
    expect(ts.length).toBeGreaterThan(0);
    expect(py).toEqual(ts);
  });

  it('ทุกปุ่มสแกนมีหน้า · ชื่อหน้าตรงกับปุ่ม', () => {
    for (const p of [...loadScanPage('scanner').picks, ...loadScanPage('desk').picks]) {
      expect(RC_HREF[p.key], p.key).toBeTruthy();
      const id = RC_HREF[p.key].split('/').pop()!;
      if (id === 'rs7') continue;
      expect(SCAN_LABELS[id]).toBe(p.label);
      if (p.key !== 'vcp') expect(RC_KEY[p.key as keyof typeof RC_KEY]).toBe(id);
    }
    for (const id of SCAN_ORDER) expect(!!SCAN_LABELS[id] && !!SCAN_COLORS[id] && !!SCAN_DESC[id] && !!SCAN_ROUTE_MAP[id], id).toBe(true);
  });

  it('ยังไม่มีไม้ที่ปิด = กำลังเก็บข้อมูล ไม่มี 0%', () => {
    const h = html('runtrend', {});
    expect(h).toContain('กำลังเก็บข้อมูล ตั้งแต่ 21 ธ.ค. · มี 5 วัน');
    expect(h).not.toMatch(/\d%/);
  });

  it('สแกนเล่นสั้น: ผลวันถัดไปอยู่บนสุด + ยังไม่หักค่าคอมมิชชัน', () => {
    const next_day = { n: 26, n_days: 4, avg_return_pct: -0.71, median_return_pct: -0.86, win_rate_pct: 23.08, se: 1.2, avg_high_pct: 3.09, median_high_pct: 1.8, n_no_trade: 1, n_pending: 2 };
    const h = html('top_gainer', { next_day });
    for (const t of ['ผลวันถัดไป', 'ตัวอย่างน้อย', '26 ครั้ง จาก 4 วัน', 'ยังไม่หักค่าคอมมิชชัน', 'เป็นข้อมูลประกอบ']) expect(h).toContain(t);
    expect(h.indexOf('ผลวันถัดไป')).toBeLessThan(h.indexOf('กำลังเก็บข้อมูล'));
    const x = rcExtrasFromRaw({ scans: { top_gainer: { next_day, scan_range: { first_date: '2026-12-21', n_days: 5 } } } }).th_top_gainer_daytrade!;
    expect(rcView(null, null, '0', x)).toEqual({ main: 'เปิด→ปิดวันถัดไป: ชนะ 23% · −0.71% · 26 ครั้ง', sub: null, badges: ['ตัวอย่างน้อย'] });
    expect(rcView(null, null, '0', { ...x, nextDay: null }).main).toBe('เก็บผลตั้งแต่ 21 ธ.ค. (5 วัน)');
  });

  it('eFin บอกแหล่งตามวันที่ในไฟล์ · VCP บอกว่าไม่ใช่วันทะลุ pivot', () => {
    const h = html('efin', { sources: [{ src: 'efin', first_date: '2026-01-05', last_date: '2026-12-17', n_days: 189 }, { src: 'tv', first_date: '2026-12-21', last_date: '2026-12-25', n_days: 5 }] });
    expect(h).toContain('รายชื่อถึง 17 ธ.ค. มาจากไฟล์ eFin');
    expect(h).toContain('ตั้งแต่ 21 ธ.ค. มาจาก TradingView');
    expect(html('vcp', {})).toContain('ไม่ใช่วันที่ราคาทะลุ pivot');
  });
});
