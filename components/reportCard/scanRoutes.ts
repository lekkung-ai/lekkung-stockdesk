// หน้า Report Card ของสแกน → ปุ่มสแกนของตัวเอง
import { tableHref } from '@/lib/formulaTable';

export const SCAN_ROUTE_MAP: Record<string, string> = {
  vcp: '/scanner?strategy=vcp',
  efin: '/scan-desk?filter=th_efin_formula',
  runtrend: '/scan-desk?filter=th_quality_uptrend',
  fin_vol: '/scan-desk?filter=th_fin_and_volume',
  lekkung_daytrade: tableHref('lekkung_daytrade'),
  top_gainer: '/scan-desk?filter=th_top_gainer_daytrade',
  high52: '/scan-desk?filter=th_52w_high',
  lekkung_growth: tableHref('lekkung'),
  sepa: tableHref('sepa'),
  kell: tableHref('kell'),
  breakout: tableHref('breakout'),
  oneil: tableHref('oneil'),
  ppbp: '/scan-desk?filter=ppbp',
};
