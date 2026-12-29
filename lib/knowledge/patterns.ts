import type { ShapeConfig, MarkerConfig, ZoneConfig } from './syntheticData';
import { ACCUMULATION, KELL, PIVOT, POCKET, STAGE1, STAGE2, STAGE3, STAGE4, TREND_TEMPLATE, VCP, WYCKOFF } from './shapes';

/** ตารางตามระยะ (Dow 3 ระยะ, Wyckoff 4 ระยะ) แทนรายการข้อ */
export interface PhaseTableRow {
  phase: string;
  priceBehavior: string;
  note: string; // จิตวิทยา (Dow) หรือ จุดสังเกต (Wyckoff)
}

export interface KnowledgePattern {
  id: string; // อยู่ในลิงก์ ?p= ห้ามเปลี่ยน
  name: string;
  thaiName?: string; // ชื่อสั้นใต้ปุ่มในแถบวงจร
  description: string; // คืออะไร (1–2 ประโยค)
  original?: string[]; // ตามต้นตำรับ
  checklist: string[]; // สแกนของเราเช็คอะไร
  entry: string[];
  failure: string[];
  shape: ShapeConfig;
  markers: MarkerConfig[];
  zones?: ZoneConfig[];
  phaseTable?: PhaseTableRow[];
}

export interface MaLine { kind: 'EMA' | 'SMA'; period: number; color: string }

export interface KnowledgeTab {
  id: string;
  label: string;
  intro: string;
  patterns: KnowledgePattern[];
  maLines?: MaLine[]; // เส้นค่าเฉลี่ยในกราฟของแท็บนี้ · ไม่ใส่ = ไม่มีเส้น
  cycle?: boolean; // แสดงปุ่มรูปแบบเป็นลำดับวงจร
  scanLink?: { href: string; label: string };
  source?: string;
  showRelationshipTable?: boolean;
}

const GREEN = '#34d399', RED = '#fb7185', AMBER = '#fbbf24', VIOLET = '#a5a0f5';
const mk = (atBar: number, label: string, note: string, color: string, position: MarkerConfig['position'] = 'aboveBar'): MarkerConfig => ({ atBar, label, note, color, position });

// ข้อความ 8 ข้อเดียวกับหน้า SEPA (ห้ามเขียนใหม่ ให้สองหน้าตรงกัน)
const TREND_TEMPLATE_8 = [
  'T1: ราคา > SMA150 และ SMA200',
  'T2: SMA50 > SMA150 และ SMA200',
  'T3: SMA150 > SMA200',
  'T4: SMA200 เทรนด์ขึ้น ≥ 1 เดือน',
  'T5: ราคา > SMA50',
  'T6: ราคา ≥ 52w Low × 1.30',
  'T7: ราคา ≥ 52w High × 0.75',
  'T8: RS Rating ≥ 70',
];

const STAGE_CONFIRM = 'เปลี่ยนไประดับที่ดีขึ้นต้องอยู่ครบ 3 วันทำการก่อน · ลงระดับเปลี่ยนทันที';
/** สแกน Kell มีชุดเดียว (K1–K7) ไม่ได้แยกตามขั้นของวงจร */
const KELL_ONE_SCAN = 'สแกน Kell ของเรามีชุดเดียว (K1–K7 ดูที่ EMA Crossback) หาหุ้นที่เป็นขาขึ้นแล้ว';

export const KNOWLEDGE_TABS: KnowledgeTab[] = [
  // ── 1. Market Stage ────────────────────────────────────────────────────────
  {
    id: 'market-stage',
    label: 'Market Stage',
    intro:
      'แบ่งวงจรหุ้นเป็น 4 ช่วงตามแนวคิดของ Stan Weinstein · ต้นตำรับใช้เส้นเฉลี่ย 30 สัปดาห์ ของเราดัดแปลงเป็น EMA15 / EMA50 / EMA200 รายวัน และแบ่งย่อยเป็น 7 ระดับ',
    maLines: [{ kind: 'EMA', period: 50, color: '#EF9F27' }, { kind: 'EMA', period: 200, color: '#c77dff' }],
    scanLink: { href: '/market-stage', label: 'เปิดหน้า Market Stage' },
    source: 'Stan Weinstein, Secrets for Profiting in Bull and Bear Markets (1988) · เกณฑ์ EMA เป็นของ StockDesk',
    patterns: [
      {
        id: 'stage1-basing',
        name: 'Stage 1 — Basing',
        description: 'หุ้นหยุดลงแล้วแกว่งทำฐานหลังขาลงยาว ยังไม่เลือกทาง ในสแกนของเราคือ Recovery และ Accumulation',
        original: [
          'ราคาแกว่งขึ้นลงรอบเส้นเฉลี่ย 30 สัปดาห์ ที่เลิกลาดลงและเริ่มแบน',
          'วอลุ่มมักเบาลงระหว่างทำฐาน แล้วเพิ่มขึ้นตอนออกจากฐาน',
        ],
        checklist: [
          'Recovery: ราคาเหนือ EMA50 แต่ยังใต้ EMA200 และ EMA50 ต่ำกว่า EMA200',
          'Accumulation: ราคาเหนือทั้ง EMA50 และ EMA200 แต่ EMA50 ยังต่ำกว่า EMA200',
          STAGE_CONFIRM,
          'ไม่ได้เช็ควอลุ่มหรือความกว้างของฐาน',
        ],
        entry: ['ยังไม่ใช่จุดซื้อหลัก รอทะลุฐานเข้า Stage 2', 'EMA50 ตัดขึ้นเหนือ EMA200 = สแกนเปลี่ยนเป็น Bull'],
        failure: ['ราคาหลุดกลับใต้ EMA50 = อาจเป็นแค่การเด้งใน Stage 4'],
        shape: STAGE1,
        zones: [
          { fromBar: 318, toBar: 383, color: 'rgba(251,191,36,0.09)', label: 'Recovery' },
          { fromBar: 384, toBar: 409, color: 'rgba(52,211,153,0.10)', label: 'Accumulation' },
        ],
        markers: [
          mk(280, 'หยุดลง', 'ราคาเลิกทำจุดต่ำใหม่ วอลุ่มเบาลง', AMBER, 'belowBar'),
          mk(345, 'Recovery', 'ราคาเหนือ EMA50 แต่ยังใต้ EMA200', AMBER, 'belowBar'),
          mk(384, 'Accumulation', 'ราคาข้ามเหนือ EMA200 แต่ EMA50 ยังตามไม่ทัน', GREEN, 'belowBar'),
        ],
      },
      {
        id: 'stage2-advancing',
        name: 'Stage 2 — Advancing',
        description: 'ขาขึ้น ราคาและเส้นค่าเฉลี่ยเรียงตัวขึ้น เป็นช่วงที่เหมาะกับการถือหุ้น ในสแกนของเราคือ Bull และ S.Bull',
        original: [
          'ราคาทะลุฐานขึ้นเหนือเส้น 30 สัปดาห์ และเส้นเริ่มชันขึ้น',
          'วอลุ่มวันหรือสัปดาห์ที่ทะลุควรมากกว่าปกติชัดเจน',
          'จุดสูงและจุดต่ำยกขึ้นเรื่อยๆ',
        ],
        checklist: [
          'Bull: ราคาเหนือ EMA50 และ EMA200 และ EMA50 สูงกว่า EMA200',
          'S.Bull: ผ่าน Bull และราคาเหนือ EMA15 และ EMA15 สูงกว่า EMA50',
          STAGE_CONFIRM,
          'ไม่ได้เช็ควอลุ่มวันทะลุฐาน',
        ],
        entry: ['ทะลุฐานพร้อมวอลุ่ม', 'หรือย่อใกล้ EMA50 แล้วยืนได้'],
        failure: ['ปิดใต้ EMA50 = เปลี่ยนเป็น Warning ทันที', 'ราคาอยู่ห่าง EMA50 มาก = เสี่ยงย่อแรงถ้าไล่ซื้อ'],
        shape: STAGE2,
        markers: [
          mk(234, 'ทะลุฐาน', 'ราคาข้ามเหนือ EMA200 วอลุ่มเพิ่ม', GREEN, 'belowBar'),
          mk(254, 'EMA50 ตัดขึ้น', 'EMA50 เหนือ EMA200 = เข้า Bull / S.Bull', GREEN, 'belowBar'),
          mk(318, 'ย่อแล้วรับอยู่', 'ย่อใกล้ EMA50 แต่ปิดเหนือเส้น', AMBER, 'belowBar'),
        ],
      },
      {
        id: 'stage3-topping',
        name: 'Stage 3 — Topping',
        description: 'ขาขึ้นหมดแรง ราคาแกว่งกว้างไม่ไปต่อ ในสแกนของเราคือ Warning และ Distribution',
        original: ['ราคาแกว่งตัดเส้น 30 สัปดาห์ไปมา และเส้นเริ่มแบน', 'วอลุ่มมักสูงแต่ราคาไม่ไปไหน'],
        checklist: [
          'Warning: ราคาใต้ EMA50 แต่ยังเหนือ EMA200 และ EMA50 สูงกว่า EMA200',
          'Distribution: ราคาใต้ทั้ง EMA50 และ EMA200 แต่ EMA50 ยังสูงกว่า EMA200',
          'ลงระดับเปลี่ยนทันที ไม่ต้องรอยืนยัน',
        ],
        entry: ['ไม่ใช่จุดซื้อใหม่ ใช้ทบทวนหุ้นที่ถือและจุดตัดขาดทุน'],
        failure: ['Warning อาจเป็นแค่การย่อในขาขึ้น ราคากลับเหนือ EMA50 ได้', 'ถึงขั้น Distribution แล้ว EMA50 ตัดลงใต้ EMA200 = เข้า Stage 4'],
        shape: STAGE3,
        zones: [
          { fromBar: 302, toBar: 369, color: 'rgba(251,191,36,0.09)', label: 'แกว่งรอบ EMA50 (Warning สลับ Bull)' },
          { fromBar: 370, toBar: 381, color: 'rgba(251,113,133,0.13)', label: 'Distribution' },
        ],
        markers: [
          mk(289, 'ยอด', 'ขึ้นมาไกลแล้ว หลังจากนี้ไม่ไปต่อ', AMBER),
          mk(302, 'Warning', 'ปิดใต้ EMA50 แต่ยังเหนือ EMA200', AMBER, 'belowBar'),
          mk(370, 'Distribution', 'ปิดใต้ทั้งสองเส้น แต่ EMA50 ยังเหนือ EMA200', RED),
        ],
      },
      {
        id: 'stage4-declining',
        name: 'Stage 4 — Declining',
        description: 'ขาลงเต็มตัว ราคาอยู่ใต้เส้นค่าเฉลี่ยที่ลาดลง ในสแกนของเราคือ Bear',
        original: ['ราคาหลุดกรอบ Stage 3 ลงใต้เส้น 30 สัปดาห์ และเส้นลาดลง', 'จุดสูงและจุดต่ำลดลงเรื่อยๆ การเด้งมักไปไม่ถึงเส้น'],
        checklist: ['Bear: ราคาใต้ EMA50 และ EMA200 และ EMA50 ต่ำกว่า EMA200', 'ลงระดับเปลี่ยนทันที ไม่ต้องรอยืนยัน'],
        entry: ['ไม่ซื้อ รอให้ทำฐานเป็น Stage 1 ก่อน'],
        failure: ['ราคาเด้งแรงแต่ยังใต้ EMA50 ยังเป็นขาลง', 'ราคาลงมามากไม่ได้แปลว่าใกล้จุดต่ำสุด'],
        shape: STAGE4,
        markers: [
          mk(256, 'หลุดทั้งสองเส้น', 'เริ่มจาก Distribution', AMBER),
          mk(278, 'Bear', 'EMA50 ตัดลงใต้ EMA200', RED),
          mk(298, 'เด้งไม่ถึงเส้น', 'เด้งแล้วยังใต้ EMA50 และลงต่อ', RED),
        ],
      },
    ],
  },

  // ── 2. SEPA ────────────────────────────────────────────────────────────────
  {
    id: 'sepa',
    label: 'SEPA',
    intro:
      'วิธีของ Mark Minervini ทำเป็นลำดับ: ผ่าน Trend Template ก่อน (หุ้นเป็นขาขึ้นจริง) แล้วค่อยหาฐาน VCP เพื่อจับจังหวะเข้าตอนทะลุ pivot',
    maLines: [{ kind: 'SMA', period: 50, color: '#EF9F27' }, { kind: 'SMA', period: 150, color: '#4f9cf9' }, { kind: 'SMA', period: 200, color: '#c77dff' }],
    scanLink: { href: '/scanner?strategy=sepa&view=table', label: 'เปิดผลสแกน SEPA' },
    source: 'Mark Minervini, Trade Like a Stock Market Wizard (2013)',
    patterns: [
      {
        id: 'trend-template',
        name: 'Trend Template (8 ข้อ)',
        description: 'ด่านแรกของ SEPA ใช้คัดหุ้นที่เป็นขาขึ้นชัดเจน ต้องผ่านครบทั้ง 8 ข้อ',
        original: ['8 ข้อนี้เป็นตัวกรองแนวโน้ม ไม่ใช่สัญญาณซื้อ', 'ต้นตำรับแนะ RS ตั้งแต่ 70 ขึ้นไป ยิ่งสูงยิ่งดี'],
        checklist: [...TREND_TEMPLATE_8, 'หุ้นที่ซื้อขายเฉลี่ยต่ำกว่า 10 ลบ./วัน ไม่ถูกตัดออก แต่ติดป้ายสภาพคล่องต่ำ'],
        entry: ['ผ่านครบแล้วให้รอฐาน VCP หรือจุดทะลุ pivot ไม่ซื้อเพราะผ่าน 8 ข้ออย่างเดียว'],
        failure: ['ราคาย่อหลุด SMA50 = ตกข้อ T5 และหลุดรายชื่อวันนั้น', 'หุ้นที่ขึ้นมาไกลแล้วก็ผ่านได้ ต้องดูว่าอยู่ช่วงไหนของรอบ'],
        shape: TREND_TEMPLATE,
        markers: [
          mk(306, 'ผ่านครบครั้งแรก', 'T1–T7 ผ่านพร้อมกัน (T8 ต้องเทียบหุ้นทั้งตลาด)', GREEN, 'belowBar'),
          mk(336, 'หลุดชั่วคราว', 'ย่อใต้ SMA50 = ตก T5', RED, 'belowBar'),
          mk(440, 'ผ่านต่อเนื่อง', 'ราคาอยู่เหนือเส้นที่เรียงตัวขึ้น 50 > 150 > 200', GREEN, 'belowBar'),
        ],
      },
      {
        id: 'vcp',
        name: 'VCP (Volatility Contraction Pattern)',
        description: 'ฐานที่ราคาแกว่งแคบลงทีละรอบ พร้อมวอลุ่มที่แห้งลง แปลว่าแรงขายใกล้หมด',
        original: [
          'หดตัว 2–6 รอบ แต่ละรอบตื้นลงราวครึ่งหนึ่งของรอบก่อน',
          'วอลุ่มแห้งชัดเจนในรอบสุดท้าย',
          'pivot = จุดสูงของการหดตัวรอบสุดท้าย',
        ],
        checklist: [
          'คำนวณเฉพาะหุ้นที่ผ่าน Trend Template ครบแล้ว',
          'ฐานเริ่มจากจุดสูงสุดใน 325 วันทำการล่าสุด และยาวอย่างน้อย 15 วัน',
          'หดตัวจริง = ทุกรอบลึกไม่เกิน 75% ของรอบก่อน',
          'กลุ่ม "ใกล้ pivot" = หดตัวตั้งแต่ 2 รอบ และราคาต่ำกว่า pivot ไม่เกิน 5%',
          'แสดงค่าวอลุ่มเทียบเฉลี่ย 50 วัน แต่ไม่ใช้ตัดหุ้นออก',
        ],
        entry: ['ราคาทะลุ pivot คือจุดสูงของการหดตัวรอบสุดท้าย พร้อมวอลุ่มเพิ่ม', 'จุดตัดขาดทุนที่ระบบคำนวณ = 7% ใต้ pivot'],
        failure: ['รอบหลังลึกกว่ารอบก่อน = ไม่ใช่ VCP', 'ทะลุแล้วปิดกลับลงใต้ pivot = ทะลุหลอก'],
        shape: VCP,
        markers: [
          mk(320, 'ยอดฐาน', 'เริ่มพักตัว', AMBER),
          mk(335, 'หดรอบ 1', 'ลึกประมาณ 20%', VIOLET, 'belowBar'),
          mk(365, 'หดรอบ 2', 'ลึกประมาณ 10%', VIOLET, 'belowBar'),
          mk(386, 'หดรอบ 3', 'ลึกประมาณ 5% วอลุ่มแห้ง', VIOLET, 'belowBar'),
          mk(395, 'ทะลุ pivot', 'ปิดเหนือจุดสูงของรอบ 3 พร้อมวอลุ่ม', GREEN),
        ],
      },
      {
        id: 'breakout-pivot',
        name: 'Breakout from Pivot',
        description: 'วันที่ราคาทะลุ pivot ของฐานขึ้นไปพร้อมวอลุ่ม เป็นจังหวะเข้าของ SEPA',
        original: ['ซื้อใกล้ pivot ที่สุด ไม่ไล่เมื่อราคาไปไกลแล้ว', 'วอลุ่มวันทะลุควรมากกว่าค่าเฉลี่ยชัดเจน', 'กำหนดจุดตัดขาดทุนก่อนซื้อ'],
        checklist: [
          'สแกนหาหุ้นที่ใกล้ pivot ไม่ได้ยืนยันวันที่ทะลุ',
          'ไม่ได้เช็ควอลุ่มวันทะลุ ต้องดูเองที่กราฟหุ้น',
        ],
        entry: ['วันที่ราคาผ่าน pivot พร้อมวอลุ่ม', 'หรือย่อกลับมาทดสอบ pivot แล้วยืนได้'],
        failure: ['วอลุ่มไม่มา = ทะลุแล้วมักไปไม่ไกล', 'ปิดกลับลงในฐาน = สัญญาณล้มเหลว ให้ทำตามจุดตัดขาดทุน'],
        shape: PIVOT,
        markers: [
          mk(294, 'ยอดฐาน', 'แนวที่ราคาขึ้นไปไม่ผ่าน', AMBER),
          mk(345, 'พักรอบสุดท้าย', 'แคบลงและวอลุ่มแห้ง', VIOLET, 'belowBar'),
          mk(352, 'ทะลุ', 'ปิดเหนือยอดฐาน วอลุ่มหลายเท่าของช่วงพัก', GREEN, 'belowBar'),
          mk(360, 'กลับมาทดสอบ', 'ย่อลงมาแต่ยังอยู่เหนือยอดฐานเดิม', GREEN, 'belowBar'),
        ],
      },
    ],
  },

  // ── 3. Oliver Kell ─────────────────────────────────────────────────────────
  {
    id: 'oliver-kell',
    label: 'Oliver Kell',
    intro:
      'Cycle of Price Action ของ Oliver Kell ดูราคาเทียบ EMA10 และ EMA20 เป็นวงจร 6 ขั้น เริ่มจากปลายขาลง ผ่านขาขึ้น จนขาขึ้นจบ · กดแต่ละขั้นเพื่อดูตัวอย่าง',
    cycle: true,
    maLines: [{ kind: 'EMA', period: 10, color: '#4f9cf9' }, { kind: 'EMA', period: 20, color: '#EF9F27' }],
    scanLink: { href: '/scanner?strategy=kell&view=table', label: 'เปิดผลสแกน Kell' },
    source: 'Oliver Kell, Victory in Stock Trading (2021) · TraderLion, Cycle of Price Action',
    patterns: [
      {
        id: 'reversal-extension',
        name: 'Reversal Extension',
        thaiName: 'ปลายขาลง ถูกเทแล้วเด้ง',
        description: 'เกิดปลายขาลง ราคาถูกเทจนยืดห่างใต้ EMA10 / EMA20 มาก แล้วเด้งกลับ เป็นสัญญาณแรกว่าอาจเจอจุดต่ำ',
        original: ['ราคาอยู่ห่างใต้ EMA10 / EMA20 ผิดปกติ มักมาพร้อมวอลุ่มเทขายหนัก', 'แท่งกลับตัวขึ้นหลังจากนั้นคือสัญญาณ', 'ต้นตำรับแนะให้รอ Wedge Pop หรือ EMA Crossback ก่อน'],
        checklist: ['ไม่มีสแกนหาจุดนี้', KELL_ONE_SCAN],
        entry: ['ยังเสี่ยงสูง คนส่วนใหญ่ควรแค่จดไว้ติดตาม แล้วรอขั้นถัดไป'],
        failure: ['เด้งแล้วลงทำจุดต่ำใหม่ = ขาลงยังไม่จบ', 'ราคายังอยู่ใต้ EMA20 ตลอด จึงยังไม่ใช่ขาขึ้น'],
        shape: KELL.reversal,
        markers: [
          mk(81, 'ยืดห่างใต้เส้น', 'ราคาต่ำกว่า EMA10 เกิน 10% วอลุ่มเทขายพุ่ง', RED, 'belowBar'),
          mk(84, 'เริ่มกลับ', 'เด้งขึ้นเข้าหา EMA10', GREEN, 'belowBar'),
        ],
      },
      {
        id: 'wedge-pop',
        name: 'Wedge Pop',
        thaiName: 'กลับเหนือเส้นครั้งแรก',
        description: 'หลังขาลง ราคาบีบตัวแคบ แล้วกลับขึ้นเหนือ EMA10 / EMA20 ครั้งแรก เป็นจุดเริ่มของขาขึ้นรอบใหม่',
        original: ['ราคาบีบแคบใต้หรือแถว EMA10 / EMA20', 'ปิดกลับเหนือทั้งสองเส้นพร้อมวอลุ่ม = จุดเข้าแรกของวงจร'],
        checklist: ['ไม่มีสแกนหาจุดนี้ เพราะตอนนั้น SMA50 / SMA200 มักยังไม่เรียงตัวขึ้น', KELL_ONE_SCAN],
        entry: ['วันที่ปิดเหนือ EMA10 และ EMA20 ครั้งแรก', 'จุดตัดขาดทุนมักอยู่ใต้ช่วงที่บีบแคบ'],
        failure: ['ปิดกลับลงใต้ทั้งสองเส้น = ยังไม่ใช่ขาขึ้นรอบใหม่', 'วอลุ่มไม่เพิ่ม = น้ำหนักสัญญาณน้อย'],
        shape: KELL.wedgePop,
        markers: [
          mk(81, 'Reversal Extension', 'จุดต่ำของรอบ', RED, 'belowBar'),
          mk(108, 'บีบแคบ', 'แกว่งแคบ ยังปิดใต้ EMA20 วอลุ่มแห้ง', VIOLET, 'belowBar'),
          mk(115, 'Wedge Pop', 'ปิดเหนือ EMA10 และ EMA20 ครั้งแรก วอลุ่มพุ่ง', GREEN, 'belowBar'),
        ],
      },
      {
        id: 'ema-crossback',
        name: 'EMA Crossback',
        thaiName: 'ย่อหาเส้นครั้งแรก',
        description: 'หลัง Wedge Pop ราคาย่อกลับมาทดสอบ EMA10 / EMA20 ครั้งแรก แล้วมีแรงซื้อรับ',
        original: ['ดูที่ราคาย่อมาหาเส้น ไม่ใช่เส้น EMA10 ตัด EMA20', 'ย่อแล้ววอลุ่มเบา และปิดยืนเหนือ EMA20 ได้', 'ใช้เป็นจุดเข้า หรือเพิ่มจากไม้แรก'],
        checklist: [
          'K1: ราคา > SMA50 · K2: SMA50 > SMA200 · K3: SMA200 สูงกว่า 20 วันก่อน',
          'K4: ราคาเหนือ EMA10 และ EMA20 · K5: EMA10 > EMA20',
          'K6: EMA10 และ EMA20 สูงกว่า 5 วันก่อน',
          'K7: ราคาห่าง EMA10 หรือ EMA20 ไม่เกิน 3.5%',
          'ป้าย "EMAC Buy" = ผ่านครบ และ EMA10 เพิ่งตัดขึ้นเหนือ EMA20 วันนี้ · ชื่อคล้าย EMA Crossback แต่ไม่ใช่นิยามเดียวกัน',
          'ป้าย "Trend Riding" = ผ่านครบ แต่ไม่ได้เพิ่งตัด',
        ],
        entry: ['วันที่ราคาแตะแถว EMA10 / EMA20 แล้วเด้งขึ้น', 'จุดตัดขาดทุนมักอยู่ใต้จุดต่ำของการย่อ'],
        failure: ['ปิดหลุด EMA20 = การย่อไม่ใช่จุดรับ', 'ย่อมาหาเส้นหลายรอบแล้ว ความได้เปรียบลดลง'],
        shape: KELL.crossback,
        markers: [
          mk(115, 'Wedge Pop', 'กลับเหนือเส้นครั้งแรก', GREEN, 'belowBar'),
          mk(137, 'EMA Crossback', 'ลงมาแตะโซน EMA10 / EMA20 แต่ปิดเหนือ EMA20', GREEN, 'belowBar'),
          mk(140, 'แรงซื้อรับ', 'ปิดกลับเหนือ EMA10', GREEN),
        ],
      },
      {
        id: 'base-n-break',
        name: "Base n' Break",
        thaiName: 'พักฐานแล้วทะลุ',
        description: 'หลัง EMA Crossback หุ้นขึ้นต่อ แล้วพักตัวแคบรอให้ EMA10 / EMA20 ตามมาทัน ก่อนทะลุขึ้นอีกรอบ',
        original: ['ฐานแคบ ราคายืนแถว EMA10 / EMA20 ได้', 'ทะลุฐานพร้อมวอลุ่ม ใช้เพิ่มไม้', 'ผ่านมาแล้วประมาณ 2 รอบ ถือว่าเริ่มเข้าปลายวงจร'],
        checklist: ['ไม่มีสแกนนับฐานหรือจับวันทะลุตามแบบนี้', KELL_ONE_SCAN],
        entry: ['วันที่ปิดเหนือยอดฐานพร้อมวอลุ่ม'],
        failure: ['ทะลุแล้วปิดกลับลงในฐาน = ทะลุหลอก', 'ฐานรอบหลังๆ เสี่ยงกว่ารอบแรก'],
        shape: KELL.base,
        markers: [
          mk(137, 'EMA Crossback', 'ย่อหาเส้นครั้งแรก', GREEN, 'belowBar'),
          mk(165, 'พักฐาน', 'แกว่งแคบ EMA10 ตามมาทัน วอลุ่มแห้ง', VIOLET, 'belowBar'),
          mk(173, 'ทะลุฐาน', 'ปิดเหนือยอดฐาน', GREEN, 'belowBar'),
        ],
      },
      {
        id: 'exhaustion-extension',
        name: 'Exhaustion Extension',
        thaiName: 'ยืดเหนือเส้น ขายทำกำไร',
        description: 'ปลายขาขึ้น ราคาเร่งจนยืดห่างเหนือ EMA10 / EMA20 มาก เป็นจุดขายทำกำไร ไม่ใช่จุดซื้อ',
        original: ['มักเกิดหลังผ่าน Base n\' Break มาหลายรอบ', 'แท่งยาวต่อเนื่อง วอลุ่มสูงกว่าปกติ', 'ทยอยขายขณะที่ยังมีแรงซื้อ'],
        checklist: ['ไม่มีสแกนเตือนจุดนี้', 'หุ้นที่ห่างเกิน 3.5% จากทั้ง EMA10 และ EMA20 จะตกข้อ K7 จึงไม่ติดสแกน Kell'],
        entry: ['ไม่ใช่จุดซื้อ ใช้ขายทำกำไรบางส่วนหรือขยับจุดขาย'],
        failure: ['หุ้นแรงยืดต่อได้อีก จึงมักทยอยขายแทนขายหมดครั้งเดียว', 'ซื้อไล่ตรงนี้ จุดตัดขาดทุนจะอยู่ไกลมาก'],
        shape: KELL.exhaustion,
        markers: [
          mk(173, "Base n' Break", 'ทะลุฐานก่อนหน้า', GREEN, 'belowBar'),
          mk(225, 'Exhaustion Extension', 'ราคาเหนือ EMA10 ประมาณ 9% วอลุ่มพุ่ง', AMBER),
          mk(230, 'ย่อแรง', 'หลุด EMA10 ภายในไม่กี่วัน', RED),
        ],
      },
      {
        id: 'wedge-drop',
        name: 'Wedge Drop',
        thaiName: 'หลุดเส้น ขาขึ้นจบ',
        description: 'หลัง Exhaustion Extension ราคาบีบแคบ แล้วหลุดใต้ EMA10 / EMA20 ครั้งแรก แปลว่าขาขึ้นรอบนี้จบ',
        original: ['เป็นด้านกลับของ Wedge Pop', 'ปิดใต้ทั้ง EMA10 และ EMA20 = สัญญาณออก'],
        checklist: ['ไม่มีสแกนเตือนจุดนี้', 'ราคาใต้ EMA10 หรือ EMA20 จะตกข้อ K4 จึงหลุดจากสแกน Kell'],
        entry: ['ไม่ใช่จุดซื้อ เป็นจุดออกของหุ้นที่ยังถืออยู่'],
        failure: ['ราคาอาจเด้งกลับมาทดสอบเส้นจากด้านล่าง ยังไม่ใช่ขาขึ้นจนกว่าจะกลับเหนือเส้นได้', 'ถ้ากลับเหนือทั้งสองเส้นเร็ว อาจเป็นการหลุดหลอก'],
        shape: KELL.wedgeDrop,
        markers: [
          mk(225, 'Exhaustion Extension', 'ยืดห่างเหนือเส้น', AMBER),
          mk(240, 'บีบแคบ', 'แกว่งแคบเหนือ EMA20 ไม่ทำจุดสูงใหม่', VIOLET),
          mk(249, 'Wedge Drop', 'ปิดใต้ EMA10 และ EMA20 ครั้งแรก', RED),
        ],
      },
    ],
  },

  // ── 4. Breakout ────────────────────────────────────────────────────────────
  {
    id: 'breakout',
    label: 'Breakout',
    intro: 'หาหุ้นที่ทำฐานยาวแล้วราคาขึ้นมาใกล้ยอดฐาน · สแกนนี้หาหุ้นที่ "ใกล้ทะลุ" ไม่ใช่หุ้นที่ทะลุแล้ว',
    maLines: [{ kind: 'SMA', period: 150, color: '#4f9cf9' }],
    scanLink: { href: '/scan-desk?filter=breakout&view=table', label: 'เปิดผลสแกน Breakout' },
    source: 'แนวคิดฐานและการทะลุจาก Stan Weinstein และ Mark Minervini · เกณฑ์ตัวเลขเป็นของ StockDesk',
    patterns: [
      {
        id: 'accumulation-to-breakout',
        name: 'Accumulation → Breakout',
        description: 'หุ้นแกว่งในกรอบยาวโดยเส้นเฉลี่ยแบน แล้วราคาขยับขึ้นมาใกล้ยอดกรอบ เตรียมเลือกทาง',
        original: ['ฐานยิ่งนานและวอลุ่มยิ่งแห้ง แรงขายยิ่งน้อย', 'วันทะลุควรมีวอลุ่มมากกว่าปกติชัดเจน'],
        checklist: [
          'ซื้อขายเฉลี่ย 50 วัน ≥ 10 ลบ./วัน',
          'ฐาน = ราคาปิด 150 วันล่าสุด กว้างไม่เกิน 45%',
          'SMA150 แบน: เปลี่ยนไม่เกิน ±2.5% เทียบ 20 วันก่อน',
          'ราคาต่ำกว่ายอดฐาน 0–5% และเหนือ SMA150',
          'ไม่ได้เช็คว่าวอลุ่มแห้งในฐาน และไม่ได้เช็ควอลุ่มวันทะลุ ต้องดูเอง',
        ],
        entry: ['วันที่ปิดเหนือยอดฐานพร้อมวอลุ่ม', 'ติดสแกน = ใส่รายชื่อเฝ้าดู ยังไม่ใช่สัญญาณซื้อ'],
        failure: ['ใกล้ยอดฐานแล้วถูกขายกลับลงไป เกิดได้บ่อย', 'ทะลุด้วยวอลุ่มเบา เสี่ยงเป็นทะลุหลอก'],
        shape: ACCUMULATION,
        zones: [{ fromBar: 175, toBar: 322, color: 'rgba(158,158,158,0.10)', label: 'ฐาน' }],
        markers: [
          mk(246, 'ยอดฐาน', 'แนวที่ขึ้นมาแล้วไม่ผ่าน', AMBER),
          mk(272, 'ก้นฐาน', 'รอบหลังแกว่งแคบลง', VIOLET, 'belowBar'),
          mk(320, 'จุดที่สแกนเจอ', 'ต่ำกว่ายอดฐานไม่เกิน 5% เหนือ SMA150', GREEN, 'belowBar'),
          mk(323, 'ทะลุ', 'ปิดเหนือยอดฐานพร้อมวอลุ่ม (สแกนไม่ได้เช็คขั้นนี้)', GREEN),
        ],
      },
    ],
  },

  // ── 5. PPBP ────────────────────────────────────────────────────────────────
  {
    id: 'ppbp',
    label: 'PPBP',
    intro: 'Pocket Pivot Buy Point ของ Gil Morales และ Chris Kacher ใช้วอลุ่มจับแรงซื้อเข้าก่อนที่ราคาจะทะลุฐาน',
    maLines: [{ kind: 'SMA', period: 50, color: '#EF9F27' }],
    scanLink: { href: '/scan-desk?filter=ppbp', label: 'เปิดผลสแกน PPBP' },
    source: 'Gil Morales & Chris Kacher, Trade Like an O\'Neil Disciple (2010) · เงื่อนไขเทียบวอลุ่มเฉลี่ย 50 วันเป็นของ StockDesk',
    patterns: [
      {
        id: 'pocket-pivot',
        name: 'Pocket Pivot',
        description: 'วันที่หุ้นขึ้นด้วยวอลุ่มมากกว่าวันลงทุกวันใน 10 วันก่อนหน้า แปลว่ามีแรงซื้อเข้าตั้งแต่ยังอยู่ในฐาน',
        original: [
          'วันขึ้น = ราคาปิดสูงกว่าวันก่อน',
          'วอลุ่มมากกว่าวันลงที่วอลุ่มสูงสุดใน 10 วันก่อนหน้า',
          'ต้องเกิดในฐานที่ดี หรือแถวเส้น 10 วัน / 50 วัน',
        ],
        checklist: [
          'ราคาปิดสูงกว่าราคาเปิด (ต้นตำรับเทียบกับราคาปิดวันก่อน)',
          'วอลุ่มมากกว่าวันลงที่วอลุ่มสูงสุดใน 10 วันก่อนหน้า (วันลง = ปิดไม่สูงกว่าเปิด)',
          'วอลุ่มมากกว่าเฉลี่ย 50 วันก่อนหน้า (เราเพิ่มเอง)',
          'ไม่ได้เช็คว่าอยู่ในฐานหรือใกล้เส้นเฉลี่ย ต้องดูเอง',
        ],
        entry: ['ซื้อในวันที่เกิด เมื่อหุ้นอยู่ในฐานหรือแถวเส้น 10 / 50 วัน'],
        failure: ['เกิดตอนราคาห่างจากเส้น 50 วันมาก = ไล่ราคา', 'เกิดในขาลงใต้เส้น 50 วัน มักเป็นแค่การเด้ง'],
        shape: POCKET,
        zones: [{ fromBar: 86, toBar: 133, color: 'rgba(158,158,158,0.10)', label: 'ฐาน' }],
        markers: [
          mk(122, 'ย่อในฐาน', 'แถว SMA50 วอลุ่มวันลงเบา', VIOLET, 'belowBar'),
          mk(124, 'Pocket Pivot', 'วันขึ้น วอลุ่มมากกว่าวันลงทุกวันใน 10 วันก่อนหน้า', GREEN, 'belowBar'),
          mk(134, 'ทะลุฐาน', 'ราคาผ่านยอดฐานทีหลัง', GREEN, 'belowBar'),
        ],
      },
    ],
  },

  // ── 6. Dow Theory ────────────────────────────────────────────────────────
  {
    id: 'dow-theory',
    label: 'Dow Theory',
    intro:
      'ทฤษฎีของ Charles Dow (ผู้ก่อตั้ง Dow Jones และ Wall Street Journal) เป็นรากฐานของการวิเคราะห์ทางเทคนิคสมัยใหม่ ใช้ประเมินทิศทางตลาดภาพใหญ่ (Macro) ก่อนตัดสินใจเทรดหุ้นรายตัว — ไม่ใช่ระบบ scan เชิงตัวเลขในหน้านี้ แต่เป็นกรอบความคิดที่ Market Stage scan ของเราแปลงมาเป็นเงื่อนไขอัตโนมัติ',
    scanLink: { href: '/market-stage', label: 'เปิดหน้า Market Stage' },
    source: 'Robert Rhea, The Dow Theory (1932) · Edwards & Magee, Technical Analysis of Stock Trends (1948)',
    showRelationshipTable: true,
    patterns: [
      {
        id: 'three-movements',
        name: 'Three Movements (3 ระดับเทรนด์)',
        description:
          'Dow แบ่งการเคลื่อนไหวของราคาออกเป็น 3 ชั้นซ้อนกันตามกรอบเวลา — Primary (แนวโน้มหลัก 1-3 ปี), Secondary (การพักฐานสวนทาง Primary เป็นสัปดาห์ถึงเดือน), และ Minor (ความผันผวนรายวันที่ไม่มีนัยสำคัญ) นักลงทุนต้องแยกให้ออกว่ากำลังเห็นระดับไหนอยู่ ไม่ให้ Secondary หรือ Minor มาบดบัง Primary',
        checklist: [],
        original: [
          'ตลาด "discount" ทุกอย่างไว้ในราคาแล้ว — ข้อมูลที่รู้กันทั่วไปสะท้อนอยู่ในราคาปัจจุบันแล้วเสมอ',
          'ต้องหา Primary Trend (แนวโน้มหลัก) ให้เจอก่อน แล้วอยู่ฝั่งเดียวกับตลาด ไม่สวนเทรนด์หลัก',
          'Secondary Movement เป็นแค่การพักฐานสวนทาง Primary ชั่วคราว (สัปดาห์-เดือน) ไม่ใช่การกลับตัวของเทรนด์หลัก',
          'Minor Movement คือความผันผวนรายวันที่เป็น "นอยส์" ไม่มีนัยสำคัญต่อทิศทางใหญ่',
          'Volume ต้องยืนยันเทรนด์ — เบรคแนวต้านแต่ volume แห้ง = สัญญาณไม่แข็งแรง',
          'ดัชนีต้องยืนยันกันเอง (เช่น Dow Industrials ต้องเคลื่อนไหวสอดคล้องกับ Dow Transportation) สัญญาณเทรนด์ถึงจะเชื่อถือได้เต็มที่',
        ],
        entry: [
          'ใช้ Primary Trend เป็นตัวกรองทิศทางใหญ่ก่อนเปิดสถานะ — ถ้า Primary เป็นขาขึ้น ให้เน้นหา setup ฝั่งซื้อเป็นหลัก',
        ],
        failure: [
          'การเข้าไม้สวน Primary Trend เพียงเพราะ Secondary Movement ดูน่าดึงดูด มักจบด้วยการโดนเทรนด์หลักที่แข็งแกร่งกว่าลากกลับ',
        ],
        shape: {
          seed: 601,
          startPrice: 100,
          segments: [
            { bars: 130, trendPct: 50, volatilityPct: 2.2, volumeBase: 90 },
            { bars: 35, trendPct: -18, volatilityPct: 2.5, volumeBase: 70, volumeTrendPct: -10 },
            { bars: 135, trendPct: 55, volatilityPct: 2.3, volumeBase: 100, volumeTrendPct: 15 },
          ],
        },
        zones: [
          { fromBar: 0, toBar: 130, color: 'rgba(29,158,117,0.07)', label: 'Primary (ขาขึ้นหลัก)' },
          { fromBar: 130, toBar: 165, color: 'rgba(226,75,74,0.10)', label: 'Secondary (พักฐาน)' },
          { fromBar: 165, toBar: 300, color: 'rgba(29,158,117,0.07)', label: 'Primary (ขาขึ้นหลัก)' },
        ],
        markers: [
          { atBar: 130, label: 'เริ่ม Secondary (พักฐาน)', color: '#E24B4A', position: 'aboveBar' },
          { atBar: 165, label: 'กลับสู่ Primary', color: '#1D9E75', position: 'belowBar' },
        ],
      },
      {
        id: 'primary-trend-phases',
        name: 'Primary Trend 3 Phases',
        description:
          'แนวโน้มหลัก (Primary Trend) หนึ่งรอบเต็มแบ่งได้เป็น 3 ระยะตามพฤติกรรมราคาและจิตวิทยาตลาด — Accumulation (สะสม) → Public Participation (แห่ซื้อตาม) → Distribution (กระจายขาย) เป็น pattern ที่ตลาดหุ้นสวิงวนซ้ำตลอดประวัติศาสตร์',
        checklist: [],
        entry: [],
        failure: [],
        phaseTable: [
          {
            phase: 'Accumulation',
            priceBehavior: 'ราคาซึมตัวอยู่ในกรอบแคบ เคลื่อนไหวน้อย หลังจากลงมานาน',
            note: 'ข่าวร้ายเต็มตลาด นักลงทุนรายย่อยหมดหวังเทขายทิ้ง แต่ Smart Money เริ่มเก็บสะสมเงียบๆ',
          },
          {
            phase: 'Public Participation',
            priceBehavior: 'เทรนด์ขาขึ้นชัดเจน ราคาวิ่งแรงต่อเนื่อง เป็นช่วงที่ราคาวิ่งไกลที่สุดในทั้งวงจร',
            note: 'ผลประกอบการเริ่มดีขึ้นชัดเจน นักลงทุนตามเทรนด์ (trend followers) เริ่มเข้าซื้อตาม ความเชื่อมั่นฟื้นตัว',
          },
          {
            phase: 'Distribution',
            priceBehavior: 'ราคาทำจุดสูงสุดใหม่ (new high) แต่เริ่ม choppy แกว่งกว้างไม่ไปต่อ',
            note: 'ข่าวดีเต็มสื่อ ความเชื่อมั่นสูงสุด รายย่อยแห่เข้าซื้อ ขณะที่ Smart Money ทยอยขายทำกำไร (distribute) ออกอย่างเงียบๆ',
          },
        ],
        shape: {
          seed: 602,
          startPrice: 100,
          segments: [
            { bars: 110, trendPct: -5, volatilityPct: 1.8, volumeBase: 50 },
            { bars: 160, trendPct: 85, volatilityPct: 2.3, volumeBase: 110, volumeTrendPct: 25 },
            { bars: 90, trendPct: 8, volatilityPct: 3.2, volumeBase: 100, volumeTrendPct: 10 },
          ],
        },
        zones: [
          { fromBar: 0, toBar: 110, color: 'rgba(158,158,158,0.10)', label: 'Accumulation' },
          { fromBar: 110, toBar: 270, color: 'rgba(29,158,117,0.08)', label: 'Public Participation' },
          { fromBar: 270, toBar: 360, color: 'rgba(226,75,74,0.10)', label: 'Distribution' },
        ],
        markers: [
          { atBar: 110, label: 'เข้าสู่ Public Participation', color: '#1D9E75', position: 'belowBar' },
          { atBar: 270, label: 'เข้าสู่ Distribution', color: '#EF9F27', position: 'aboveBar' },
        ],
      },
    ],
  },

  // ── 7. Wyckoff ───────────────────────────────────────────────────────────
  {
    id: 'wyckoff',
    label: 'Wyckoff',
    intro:
      'วิธีของ Richard Wyckoff เน้นอ่าน "ร่องรอย" ของนักลงทุนรายใหญ่ (Smart Money) ผ่านความสัมพันธ์ระหว่างราคาและ volume ในกราฟรายวัน เพื่อหาจุดที่รายใหญ่กำลังสะสมหรือกระจายหุ้น — ละเอียดกว่า Dow Theory ตรงที่มองระดับกราฟรายวัน ไม่ใช่ภาพรวมตลาด',
    scanLink: { href: '/market-stage', label: 'เปิดหน้า Market Stage' },
    source: 'Richard D. Wyckoff (1931) · Hank Pruden, The Three Skills of Top Trading (2007)',
    showRelationshipTable: true,
    patterns: [
      {
        id: 'three-laws',
        name: 'กฎ 3 ข้อของ Wyckoff',
        description:
          'รากฐานทั้งหมดของวิธี Wyckoff อยู่บนกฎ 3 ข้อนี้ — ใช้อ่านว่าใครกำลังควบคุมตลาด (ผู้ซื้อหรือผู้ขาย) และรายใหญ่กำลังทำอะไรอยู่เบื้องหลังการเคลื่อนไหวของราคาที่เห็น',
        checklist: ['ไม่มีสแกน Wyckoff โดยตรง ใช้อ่านกราฟประกอบ Market Stage'],
        original: [
          'Law of Supply & Demand: ราคาขึ้นเมื่อ demand มากกว่า supply และราคาลงเมื่อ supply มากกว่า demand — กฎพื้นฐานที่สุดที่กฎอื่นต่อยอดมาจากตรงนี้',
          'Law of Cause & Effect: ฐานสะสม (Cause) ยิ่งกว้างหรือใช้เวลานานเท่าไหร่ การเคลื่อนไหวครั้งต่อไป (Effect) ยิ่งไปได้ไกลเท่านั้น',
          'Law of Effort vs Result: เทียบ volume (effort) กับระยะราคาที่เคลื่อนไหวจริง (result) — ถ้า volume มหาศาลแต่ราคาแทบไม่ขยับ แปลว่ามีแรงต้านซ่อนอยู่ (Absorption)',
        ],
        entry: [
          'ใช้ Effort vs Result เป็นสัญญาณเตือน: volume สูงผิดปกติแต่ spread แคบ มักบ่งบอกว่ารายใหญ่กำลังดูดซับ (ซื้อสะสมหรือขายทิ้ง) อยู่เบื้องหลัง ควรรอดูทิศทางที่ชัดเจนกว่านี้ก่อน',
        ],
        failure: [
          'ตีความ volume สูงเป็นสัญญาณ breakout เสมอโดยไม่เทียบกับ "result" (ระยะราคา) ที่เกิดขึ้นจริง อาจพลาดสัญญาณ Absorption ที่แท้จริงคือการเขย่า ไม่ใช่การไปต่อ',
        ],
        shape: {
          seed: 701,
          startPrice: 100,
          segments: [
            { bars: 70, trendPct: -8, volatilityPct: 2, volumeBase: 70 },
            { bars: 90, trendPct: 2, volatilityPct: 1.6, volumeBase: 45, volumeTrendPct: -15 },
            { bars: 1, trendPct: 0.5, volatilityPct: 1, volumeBase: 200, volumeSpikeAt: 0, volumeSpikeMult: 3.2 },
            { bars: 15, trendPct: 3, volatilityPct: 1.8, volumeBase: 60 },
            { bars: 90, trendPct: 45, volatilityPct: 2.3, volumeBase: 110, volumeTrendPct: 20 },
          ],
        },
        zones: [
          { fromBar: 70, toBar: 161, color: 'rgba(158,158,158,0.10)', label: 'Cause (ฐานสะสม)' },
          { fromBar: 176, toBar: 266, color: 'rgba(29,158,117,0.07)', label: 'Effect' },
        ],
        markers: [
          { atBar: 160, label: 'Effort vs Result (Absorption)', color: '#7F77DD', position: 'aboveBar' },
          { atBar: 176, label: 'Breakout (Effect จาก Cause)', color: '#1D9E75', position: 'belowBar' },
        ],
      },
      {
        id: 'wyckoff-cycle',
        name: 'Wyckoff Cycle (4 ระยะ)',
        description:
          'วงจรเต็มของ Wyckoff มี 4 ระยะ: Accumulation (รายใหญ่สะสม) → Markup (ราคาขึ้น) → Distribution (รายใหญ่ขายออก) → Markdown (ราคาลง)',
        checklist: ['ไม่มีสแกน Wyckoff โดยตรง ใช้อ่านกราฟประกอบ Market Stage'],
        entry: ['หลัง Spring เมื่อราคากลับเข้ากรอบได้', 'LPS: จุดต่ำที่ยกขึ้นหลังราคาแสดงแรง (SOS) ก่อนหรือขณะออกจากกรอบ'],
        failure: ['Spring ไม่ได้เกิดทุกครั้ง กรอบสะสมหลายกรอบไม่มี Spring', 'หลุดขอบล่างแล้วไม่กลับเข้ากรอบ = ไม่ใช่ Spring แต่เป็นขาลงต่อ'],
        phaseTable: [
          {
            phase: 'Accumulation',
            priceBehavior: 'Selling Climax (SC) คือแรงขายตื่นตระหนกวอลุ่มสูงมาก จุดต่ำของ SC กลายเป็นขอบล่างของกรอบ จากนั้นราคาแกว่งในกรอบ',
            note: 'รายใหญ่รับหุ้นที่ถูกเทขาย · Spring = หลุดขอบล่างหลอกแล้วกลับเข้ากรอบ (ไม่จำเป็นต้องมีทุกครั้ง) · ปลายระยะราคาแสดงแรง (SOS) แล้วย่อเป็นจุดต่ำที่ยกขึ้น (LPS)',
          },
          {
            phase: 'Markup',
            priceBehavior: 'ราคาออกจากกรอบสะสมแล้วเป็นขาขึ้นชัดเจน จุดสูงและจุดต่ำยกขึ้นเรื่อยๆ',
            note: 'การย่อระหว่างทางมักตื้นและวอลุ่มเบา',
          },
          {
            phase: 'Distribution',
            priceBehavior: 'ราคาแกว่งในกรอบด้านบน อาจทะลุแนวต้านขึ้นไปแต่ยืนไม่ได้ (UTAD) แล้วกลับลงเข้ากรอบ',
            note: 'UTAD (Upthrust After Distribution) หลอกให้คนไล่ซื้อก่อนราคากลับลง',
          },
          {
            phase: 'Markdown',
            priceBehavior: 'ราคาหลุดขอบล่างของกรอบ Distribution แล้วลงต่อเนื่อง วอลุ่มขายหนาแน่น',
            note: 'เลี่ยงการถือหุ้น เพราะแรงขายยังไม่หมด',
          },
        ],
        shape: WYCKOFF,
        zones: [
          { fromBar: 20, toBar: 115, color: 'rgba(158,158,158,0.10)', label: 'Accumulation' },
          { fromBar: 115, toBar: 178, color: 'rgba(29,158,117,0.08)', label: 'Markup' },
          { fromBar: 178, toBar: 247, color: 'rgba(226,75,74,0.08)', label: 'Distribution' },
          { fromBar: 247, toBar: 296, color: 'rgba(226,75,74,0.15)', label: 'Markdown' },
        ],
        markers: [
          mk(29, 'SC (Selling Climax)', 'ขายตื่นตระหนก วอลุ่มสูงสุด = ขอบล่างของกรอบ', RED, 'belowBar'),
          mk(39, 'AR (เด้งแรง)', 'จุดสูงของการเด้ง = ขอบบนของกรอบ', AMBER),
          mk(92, 'Spring', 'หลุดขอบล่างหลอก แล้วกลับเข้ากรอบ', VIOLET, 'belowBar'),
          mk(106, 'SOS (แสดงแรง)', 'ขึ้นผ่านขอบบนพร้อมวอลุ่ม', GREEN),
          mk(114, 'LPS', 'ย่อเป็นจุดต่ำที่ยกขึ้น วอลุ่มเบา', GREEN, 'belowBar'),
          mk(228, 'UTAD', 'ทะลุแนวต้านหลอก แล้วกลับลง', AMBER),
        ],
      },
    ],
  },
];

// ── Dow / Wyckoff / Market Stage relationship table ─────────────────────────
// Shown once at the bottom of both the Dow Theory and Wyckoff tabs (same
// component instance, reused) — maps the three frameworks' phase names onto
// each other and onto this dashboard's own Market Stage scan labels.
export interface RelationshipRow {
  dow: string;
  wyckoff: string;
  stageLabel: string;
  stagePatternId: string; // pattern id inside the 'market-stage' tab to jump to
}

export const RELATIONSHIP_TABLE: RelationshipRow[] = [
  { dow: 'Accumulation', wyckoff: 'Accumulation (SC / Spring / LPS)', stageLabel: 'Stage 1: Recovery, Accumulation', stagePatternId: 'stage1-basing' },
  { dow: 'Public Participation', wyckoff: 'Markup', stageLabel: 'Stage 2: Bull, S.Bull', stagePatternId: 'stage2-advancing' },
  { dow: 'Distribution', wyckoff: 'Distribution (UTAD)', stageLabel: 'Stage 3: Warning, Distribution', stagePatternId: 'stage3-topping' },
  { dow: '— (Bear primary)', wyckoff: 'Markdown', stageLabel: 'Stage 4: Bear', stagePatternId: 'stage4-declining' },
];

export const RELATIONSHIP_SUMMARY: string[] = [
  'Dow Theory ใช้ประเมินทิศทางลมภาพใหญ่ (Macro) — ถ้าตลาดโดยรวมยังไม่เข้าสู่ช่วง Public Participation หุ้นที่ breakout รายตัวมักไปได้ไม่ไกล เพราะสวนทิศทางลมใหญ่',
  'Wyckoff ใช้ส่องร่องรอยของรายใหญ่ในระดับกราฟรายวัน หาจุดจบของ Accumulation (สัญญาณ Spring หรือ LPS) ที่ความเสี่ยงต่ำที่สุดก่อนเข้าสู่ Markup',
  'ทั้งสองศาสตร์ใช้ Volume เป็นตัวกรองความจริงเหมือนกัน — Dow ใช้ volume ยืนยันเทรนด์ภาพกว้าง ส่วน Wyckoff ใช้ volume จับคู่กับ spread ของแต่ละแท่งเพื่อหาจุดดักซื้อดักขายที่ละเอียดกว่า',
];

export const RELATIONSHIP_CLOSING =
  '"Market Stage" scan ของ dashboard นี้ คือการแปลง cycle เหล่านี้ให้เป็นเงื่อนไขเชิงตัวเลขที่ตรวจจับอัตโนมัติ';

export const RELATIONSHIP_REFERENCES: string[] = [
  'Rhea, R. (1932). The Dow Theory.',
  'Edwards, R. D., & Magee, J. (1948). Technical Analysis of Stock Trends.',
  'Wyckoff, R. D. (1931). The Richard D. Wyckoff Method of Trading and Investing in Stocks.',
  'Pruden, H. (2007). The Three Skills of Top Trading.',
];
