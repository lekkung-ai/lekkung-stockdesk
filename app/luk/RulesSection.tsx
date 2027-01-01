// ข้อ 6 ของ /luk (พับไว้): กฎของกลยุทธ์ + ผลทดสอบกับหุ้นไทย · เลขเกณฑ์อ่านจาก strategy.config
import type { ReactNode } from 'react';
import { fmtInt, fmtSigned, type LukStrategyConfig } from '@/lib/luk';
import { CARD, FOCUS, H2, MUTED, SOFT, signColor } from './ui';

export interface FirstTest { n: number; avg: number }

// รอบสอง: data_engine data/results/research_luk_v2/luk_v2_report.md (กฎ A2+B3+C1+D2+E1+F1 ช่วงเลือกกฎ) · ตรวจซ้ำกับ luk_v2_trades.csv แล้ว
// รายงานวิจัยไม่ได้อยู่ใน pipeline จึงเป็นค่าคงที่
const SECOND_TEST = { n: 101, avg: -1.7, source: 'ตามรายงานทดสอบ 29 ธ.ค. 2026' };

const CELL = 'px-3 py-2.5 border-b border-[#252b38] text-left align-middle';

export default function RulesSection({ config: c, firstTest }: { config: LukStrategyConfig; firstTest: FirstTest | null }) {
  const long = `EMA${c.ema_long}`;
  const rules: [string, string, string][] = [
    ['1 ตลาด', 'ดูว่าหุ้นใน watchlist ไหลไปถังไหน', 'เหมือนกัน นับจากหุ้นที่ผ่านสภาพคล่องและ ADR'],
    ['2 กลุ่ม', 'กลุ่มแข็งด้วย', 'กลุ่มชนะ SET ใน 1 เดือน'],
    ['3 หุ้น', `เหนือ EMA50 และ ${long} ฐานใหญ่ EMA บีบตัวและเรียง 9 > 21 > 50`, `EMA 9/21/50 ห่างกันไม่เกิน ${c.squeeze_max_adr} ADR และไม่ยืดเกิน ${c.extended_max_adr} ADR จาก EMA21 และ EMA21 ต้องสูงกว่า ${c.ema_rising_bars} วันทำการก่อน เตือนถ้าเส้นยังไม่เรียง 9 > 21 > 50`],
    ['4 เข้า', 'หลุดแนวรับแล้วดึงกลับ ในกราฟ 1–15 นาที', 'เปิดกราฟ 5 นาทีดูเอง เว็บบอกแค่ว่าควรเฝ้าตัวไหน'],
    ['5 Stop', `ใต้ low ของวันหรือของแท่ง ไม่เกิน ${c.max_stop_adr} ADR`, `เหมือนกัน ห่างอย่างน้อย ${c.min_stop_ticks} ช่องราคา และไม่เกิน ${c.max_stop_pct}%`],
    ['6 ขนาดไม้', `เสี่ยง ${c.risk_pct}% ต่อไม้ หุ้นทั่วไปแทบไม่เกิน ${c.max_position_pct}% ต่อตัว`, `เสี่ยง ${c.risk_pct}% รวมต้นทุนแล้ว เท่ากันทุกช่วงตลาด เว้นแต่เข้ากฎลดไม้`],
    ['6 รวมทุกไม้', 'ราว 5–8 ตัวเมื่อตลาดเอื้อ', 'เสี่ยงรวมไม่เกิน 1.5% ของพอร์ต ถือไม่เกิน 5 ตัว กลุ่มละไม่เกิน 2 ตัว ไม่ใช้มาร์จิน'],
    ['6 กฎลดไม้', 'ไม่เร่งเปิดไม้ตอนพอร์ตขาดทุน', 'โดน stop ติดกัน 15 ไม้ หรือพอร์ตถอยจากยอด 5% ให้เสี่ยงไม้ละ 0.15% จนกว่าจะได้ผล 2 ไม้\nถอยถึง 10% ให้หยุดเปิดไม้ใหม่แล้วทบทวน'],
    ['6 เบรกรายวัน', '28 เม.ย. 2026 โดน stop เกิน 5 ไม้ แล้วบอกว่าควรเทรดน้อยลง', 'โดน stop ครบ 5 ไม้ในวันเดียว ให้หยุดเปิดไม้ใหม่ทั้งวัน เริ่มได้อีกครั้งวันทำการถัดไป'],
    ['7 ขาย', 'ต้นรอบถือนาน ปลายรอบขายเข้าแรงซื้อ ที่เหลือตาม EMA9', 'กำไรถึง 3R และ 5R ขายครั้งละ 1 ใน 5 ของจำนวนที่ซื้อครั้งแรก ปลายรอบขายครั้งละ 1 ใน 3 ปัดลงทีละ 100 หุ้น ถ้าไม่ถึง 100 ไม่แบ่งขาย\nปิดวันใต้ EMA9 ขายที่เหลือเช้าวันทำการถัดไป\nขายให้หมดในวันทำการสุดท้ายก่อนประกาศงบ'],
    ['ไม่ซื้อ', 'หลุด EMA50 หรือฐานสวยหลังราคาพุ่งสุดขั้ว', `เตือนเมื่อเคยขึ้นตั้งแต่ ${c.trap_run} เท่าใน ${c.trap_win} วันทำการ แล้วร่วงจากยอดตั้งแต่ ${c.trap_drawdown_pct}%`],
  ];
  return (
    <section className="space-y-3" data-testid="luk-rules">
      <h2 className={H2}>6. กฎของกลยุทธ์ และผลทดสอบ</h2>
      <Fold title="กฎของกลยุทธ์">
        <ul className="md:hidden" data-testid="luk-rules-list">
          {rules.map(([a, b, d]) => (
            <li key={a} className="border-b border-[#252b38] py-3 last:border-b-0">
              <div className="font-bold">{a}</div>
              <div className="mt-0.5 whitespace-pre-line">{d}</div>
              <div className={`mt-1 text-[14px] ${MUTED}`}>Luk: {b}</div>
            </li>
          ))}
        </ul>
        <div className="max-md:hidden"><Table label="กฎของกลยุทธ์" min="min-w-[680px]" head={[['ขั้น', 'w-[18%]'], ['Luk ทำจริง', 'w-[41%]'], ['ใช้กับหุ้นไทย', 'w-[41%]']]}>
          {rules.map(([a, b, d]) => <tr key={a}><th scope="row" className={CELL}>{a}</th><td className={CELL}>{b}</td><td className={`${CELL} whitespace-pre-line`}>{d}</td></tr>)}
        </Table></div>
        <p className={`px-3 py-3 ${SOFT}`}>
          ตัวเลข {c.squeeze_max_adr} ADR, {c.trap_run} เท่า และ {c.trap_drawdown_pct}% ในช่องหุ้นไทยเป็นเกณฑ์ที่ตั้งเอง ยังไม่ได้ทดสอบ
        </p>
        <p className={`px-3 pb-3 ${SOFT}`}>ปลายรอบ = SET ไม่ลงมาแตะ EMA9 เลยใน 20 วันทำการล่าสุด</p>
        <p className={`px-3 pb-3 ${SOFT}`}>เพดานรวมทุกไม้ กฎลดไม้ เบรกรายวัน วิธีขาย และเกณฑ์เส้นชี้ขึ้น เป็นเกณฑ์ที่ตั้งเอง ยังไม่ได้ทดสอบ</p>
      </Fold>
      <Fold title="ผลทดสอบกับหุ้นไทย: ไม่ผ่าน">
        <Table label="ผลทดสอบกับหุ้นไทย" min="md:min-w-[560px]" head={[['ทดสอบอะไร', 'w-[60%]'], ['จำนวนไม้', 'w-[15%]'], ['เฉลี่ยต่อไม้', 'w-[25%]']]}>
          {firstTest && <TestRow id="first" name="รอบแรก: stop แคบแบบ Luk" note="Report Card ที่เป็นบวกคือถือครบ 10 วัน ไม่ใช้ stop" n={firstTest.n} avg={firstTest.avg} />}
          <TestRow id="second" name="รอบสอง: ปรับกับหุ้นไทย หักต้นทุนแล้ว" note={SECOND_TEST.source} n={SECOND_TEST.n} avg={SECOND_TEST.avg} />
        </Table>
        <p className={`px-3 py-3 ${SOFT}`}>ทดสอบจากกราฟรายวัน ส่วน Luk เข้าจากกราฟ 1–15 นาที จึงยังไม่ได้พิสูจน์วิธีของเขาตรงๆ</p>
      </Fold>
    </section>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={`${CARD} px-4 py-1 md:px-6`}>
      <summary className={`min-h-[44px] cursor-pointer py-3 text-[17px] font-bold ${FOCUS}`}>{title}</summary>
      {children}
    </details>
  );
}

function Table({ label, min, head, children }: { label: string; min: string; head: [string, string][]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className={`w-full border-separate border-spacing-0 ${min}`}>
        <thead><tr className={`text-[13px] ${MUTED}`}>{head.map(([t, w]) => <th key={t} scope="col" className={`${CELL} ${w} font-medium`}>{t}</th>)}</tr></thead>
        <tbody className="[&>tr:last-child>*]:border-b-0">{children}</tbody>
      </table>
    </div>
  );
}

function TestRow({ id, name, note, n, avg }: { id: string; name: string; note: string; n: number; avg: number }) {
  return (
    <tr data-test-row={id}>
      <th scope="row" className={`${CELL} font-normal`}>{name}<span className={`block text-[13px] ${MUTED}`}>{note}</span></th>
      <td className={`${CELL} tabular-nums`}>{fmtInt(n)}</td>
      <td className={`${CELL} font-bold tabular-nums ${signColor(avg)}`}>{fmtSigned(avg, 2)}%</td>
    </tr>
  );
}
