// ค่าร่วมของกราฟหน้า Market Breadth: ตัวหนังสือ 13px, วันที่ไทย, แกนราคากว้างเท่ากัน (กราฟที่วางต่อกันวันจะตรงกัน)
import { ColorType, TickMarkType, type DeepPartial, type ChartOptions, type IChartApi, type Time } from 'lightweight-charts';
import { formatShortThaiDate } from '@/lib/utils';
import { formatThaiDay } from '@/lib/sectorFlow';

export const CHART_H = 'h-[260px] md:h-[320px]';

export function baseOptions(el: HTMLElement): DeepPartial<ChartOptions> {
  return {
    layout: { background: { type: ColorType.Solid, color: '#13161e' }, textColor: '#a3aabb', fontSize: 13, fontFamily: getComputedStyle(el).fontFamily, attributionLogo: true },
    grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
    width: el.clientWidth,
    height: el.clientHeight,
    localization: { timeFormatter: (t: Time) => formatThaiDay(String(t)) },
    timeScale: {
      borderColor: 'rgba(255,255,255,0.08)', fixLeftEdge: true, fixRightEdge: true,
      tickMarkFormatter: (t: Time, type: TickMarkType) => {
        const s = formatShortThaiDate(String(t));
        return type === TickMarkType.Month || type === TickMarkType.Year ? s.split(' ')[1] : s;
      },
    },
    rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)', scaleMargins: { top: 0.1, bottom: 0.1 }, minimumWidth: 74 },
    crosshair: { vertLine: { color: 'rgba(255,255,255,0.35)' }, horzLine: { color: 'rgba(255,255,255,0.15)' } },
    handleScroll: false,
    handleScale: false,
  };
}

/** ปรับขนาดตามกล่อง · คืนฟังก์ชันเลิกติดตาม */
export function autosize(chart: IChartApi, el: HTMLElement): () => void {
  const ro = new ResizeObserver(() => { chart.applyOptions({ width: el.clientWidth, height: el.clientHeight }); chart.timeScale().fitContent(); });
  ro.observe(el);
  return () => ro.disconnect();
}

/** tooltip ชิดบน ฝั่งตรงข้ามกับนิ้ว / เมาส์ → ไม่บังจุดที่ชี้ */
export const tipSide = (x: number, width: number): string => (x < width / 2 ? 'right-[86px]' : 'left-2');
export const TIP = 'pointer-events-none absolute top-2 z-10 rounded-lg border border-white/[0.15] bg-[#0b0d12]/95 px-3 py-2 text-[14px] shadow-lg';
