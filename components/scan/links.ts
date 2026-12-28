import { tableHref } from '@/lib/formulaTable';

// หน้าของแต่ละกลยุทธ์ / สูตร และ Report Card ของมัน (ไม่มี = ไม่มีลิงก์)
export const PAGE_HREF: Record<string, string> = {
  sepa: tableHref('sepa'), vcp: '/scanner?strategy=vcp&view=table', kell: tableHref('kell'), rs7: '/rs-leaders', oneil: tableHref('oneil'),
  lekkung: tableHref('lekkung'), lekkung_daytrade: tableHref('lekkung_daytrade'), breakout: tableHref('breakout'),
};
export const RC_HREF: Record<string, string> = {
  sepa: '/report-card/sepa', kell: '/report-card/kell', rs7: '/report-card/rs7', oneil: '/report-card/oneil',
  vcp: '/report-card/vcp', lekkung: '/report-card/lekkung_growth', breakout: '/report-card/breakout', ppbp: '/report-card/ppbp', lekkung_daytrade: '/report-card/lekkung_daytrade',
  th_efin_formula: '/report-card/efin', th_quality_uptrend: '/report-card/runtrend', th_fin_and_volume: '/report-card/fin_vol', th_top_gainer_daytrade: '/report-card/top_gainer', th_52w_high: '/report-card/high52',
};
