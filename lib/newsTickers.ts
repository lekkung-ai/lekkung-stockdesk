// จับชื่อหุ้นในหัวข่าว (ฟังก์ชันล้วน) — ใช้กับ /api/news และ /api/research ผ่าน extractTickers ใน lib/feedParsing
// 1) รหัสต้องเป็นตัวพิมพ์ใหญ่ในหัวข่าวจริง: "Window Dressing", "Green Loan", "70 bps" ไม่ใช่หุ้น
// 2) รหัสที่เป็นคำอังกฤษทั่วไป ถ้าติดกับคำอังกฤษอื่นที่ไม่ใช่รหัสหุ้น = เป็นวลี: "SIAM SQUARE", "CSR-DIW" · "GLOBAL-HMPRO" ยังเป็นหุ้น
// 3) รหัส 2 ตัวอักษรรับเฉพาะรายชื่อ TWO (AI, IT, PT, IP … เป็นคำทั่วไปเกือบทุกครั้ง)
// 4) ชื่อไทยที่สื่อใช้เรียกบริษัท (ALIASES) · ชื่อโบรก/กองทุนที่ขึ้นต้นด้วย บล. / บลจ. ไม่นับ

/** ไม่ใช่หุ้นเกือบทุกครั้งในหัวข่าว */
const NEVER = new Set(('NEW BIG ALL AND FOR THE WAS NOW NEWS NEXT ASIA ASIAN CEO CFO USD THB GDP ETF IPO ESG AGM EGM NPL SET MAI WHO OUT OUR ARE HAS CAN '
  + 'GET ONE TWO BUY NET WIN PLAN BEAUTY PANEL STAR').split(' '));
/** เป็นทั้งรหัสหุ้นและคำ/วลีอังกฤษ → ใช้กติกาข้อ 2 */
const COMMON = new Set(('TOP THAI WORK ACE AMC BEYOND BPS BTS CITY CREDIT CSR EAST FTI GLOBAL GRAND GREEN HUMAN III IMPACT INSURE IVF MATCH MEGA META PLANET PLUS POWER PRIME '
  + 'QUICK READY SAFE SIAM SMART SOLAR STI SUN SUPER TEAM TPA VIBE WAVE WINDOW WINNER').split(' '));
const TWO = new Set('2S A5 AF AH AP BA BC BH CH CK EA HL I2 JR KC LH MC NL OR PB PF PL QH RS RT SA SC SO TK TU WP XO'.split(' '));

const ALIASES: [string, string][] = [
  ['ADVANC', 'เอไอเอส|\\bAIS\\b(?! SIAM)'], ['AMATA', 'อมตะ ?(?:คอร์ป|ซิตี้|กรุ๊ป)'], ['AOT', 'ท่าอากาศยานไทย|ทอท\\.'], ['AP', 'เอพี ?(?:ไทยแลนด์|\\()'],
  ['ASW', 'แอสเซทไวส์'], ['AWC', 'แอสเสท เวิร์?ด'], ['BA', 'บางกอกแอร์เวย์ส'], ['BAY', '(?:ธนาคาร|แบงก์|ธ\\.) ?กรุงศรี|กรุงศรี ?(?:ออโต้|คอนซูมเมอร์|คอนซูเมอร์)'],
  ['BBL', '(?:ธนาคาร|แบงก์|ธ\\.) ?กรุงเทพ(?!ฯ)'], ['BCP', 'บางจากฯ|บางจาก ?คอร์ป|กลุ่ม(?:บริษัท)?บางจาก'], ['BDMS', 'กรุงเทพดุสิตเวชการ'],
  ['BEM', 'ทางด่วนและรถไฟฟ้ากรุงเทพ'], ['BGRIM', 'บี\\. ?กริม'], ['BH', 'บำรุงราษฎร์'], ['BJC', 'บีเจซี|บิ๊กซี'], ['BTG', 'เบทาโกร'], ['BTS', 'บีทีเอส ?(?:กรุ๊ป|โฮลดิ้ง)'],
  ['CBG', 'คาราบาว'], ['CENTEL', 'เซ็นเทล'], ['CK', 'ช\\. ?การช่าง'], ['COM7', 'คอมเซเว่น'], ['CPALL', 'ซีพี ?ออลล์'], ['CPAXT', 'ซีพี ?แอ็กซ์ตร้า|แม็คโคร'],
  ['CPF', 'ซีพีเอฟ|เจริญโภคภัณฑ์อาหาร'], ['CHAO', '\\bChaosua\\b'], ['CPN', 'เซ็นทรัล ?พัฒนา|เซ็นทรัลเวิลด์'], ['CRC', 'เซ็นทรัล ?รีเทล'], ['DELTA', 'เดลต้า(?! ?แอร์)'], ['DOHOME', 'ดูโฮม'], ['DUSIT', '(?<!วิทยาลัย)ดุสิตธานี|\\bDusit Central Park\\b'],
  ['EA', 'พลังงานบริสุทธิ์'], ['EGCO', 'เอ็กโก'], ['GPSC', 'จีพีเอสซี'], ['GULF', 'กัลฟ์ ?(?:ดี|เอ็น|จับ|ลุย|ผนึก)|บริษัท กัลฟ์'], ['HMPRO', 'โฮมโปร'], ['ICHI', 'อิชิตัน'],
  ['ILM', 'อินเด็กซ์ ?ลิฟวิ่ง'], ['IRPC', 'ไออาร์พีซี'], ['ITD', 'อิตาเลียนไทย'], ['IVL', 'อินโดรามา'], ['KBANK', 'กสิกรไทย|\\bKBank\\b'], ['KKP', 'เกียรตินาคินภัทร'],
  ['KTB', '(?:ธนาคาร|แบงก์|ธ\\.) ?กรุงไทย|\\bKrungthai (?:WEALTH|NEXT|Bank)\\b'], ['KTC', 'เคทีซี'], ['LH', 'แลนด์ ?แอนด์ ?เฮ้าส์'], ['MAJOR', 'เมเจอร์ ?ซีนีเพล็กซ์'], ['MEGA', 'เมก้า ?วีแคร์|\\bMEGA We ?care\\b'],
  ['MINT', 'ไมเนอร์ ?(?:อินเตอร์|โฮเทล|ฟู้ด)|ซิซซ์เล่อร์'], ['MTC', 'เมืองไทย ?แคปปิตอล'], ['OR', 'โออาร์'], ['OSP', 'โอสถสภา'], ['PLANB', 'แพลน ?บี'], ['PSH', 'พฤกษา ?(?:โฮลดิ้ง|เรียล)'],
  ['PTT', 'ปตท(?!\\.? ?สผ)'], ['PTTEP', 'ปตท\\.? ?สผ'], ['RATCH', 'ราช ?กรุ๊ป'], ['SAUCE', 'ไทยเทพรส'], ['SAWAD', 'ศรีสวัสดิ์ ?(?:คอร์ป|เงิน|\\()'], ['SC', 'เอสซี ?แอสเสท|\\bSC Asset\\b'],
  ['SCB', 'ไทยพาณิชย์|เอสซีบี ?เอ็?กซ์|\\bSCBX\\b'], ['SCC', 'เอสซีจี(?!พี| ?(?:เดคคอร์|แพคเกจ))|\\bSCG\\b'], ['SCGP', 'เอสซีจีพี|เอสซีจี ?แพคเกจ'], ['SIRI', 'แสนสิริ'], ['SPALI', 'ศุภาลัย'],
  ['STA', 'ศรีตรัง ?แอโกร|กลุ่ม(?:บริษัท)?ศรีตรัง'], ['STECON', 'สเตคอน'], ['THAI', 'การบินไทย'], ['TIDLOR', 'เงินติดล้อ'], ['TISCO', 'ทิสโก้'], ['TOP', 'ไทยออยล์'],
  ['TRUE', 'ทรู ?คอร์ปอเรชั่น|(?<![ก-๙])ทรู (?:เปิด|จับมือ|ผนึก|ชู|โชว์)'], ['TTB', 'ทีทีบี|\\bttb\\b'], ['TU', 'ไทยยูเนี่ยน'], ['TVH', 'ไทยวิวัฒน์'], ['VGI', 'วีจีไอ'], ['WHA', 'ดับบลิวเอชเอ'],
];
const BROKER = '(?<!(?:บล|บลจ|หลักทรัพย์|กองทุน|ศูนย์วิจัย)\\.? ?)';
/** ชื่อธนาคารที่มีโบรก/ศูนย์วิจัยชื่อเดียวกัน: "กสิกรไทยคาด…", "ทิสโก้ ลุ้น SET…" = คนให้ความเห็น ไม่ใช่ข่าวของหุ้นตัวนั้น */
const SPEAKS = new Set(['BBL', 'KBANK', 'KKP', 'KTB', 'SCB', 'TISCO', 'TTB']);
const VIEW = '(?![”"’]? ?(?:ชู|คาด|มอง|แนะ|ชี้|เชียร์|ลุ้น|เคาะ|ส่อง|เตือน|ประเมิน|วิเคราะห์|หั่น|จับตา))';
const ALIAS_RE: [string, RegExp][] = ALIASES.map(([t, p]) => [t, new RegExp(`${BROKER}(?:${p})${SPEAKS.has(t) ? VIEW : ''}`)]);
const TOKEN = /(?<![A-Za-z0-9&]|[A-Za-z0-9]\.)[A-Z0-9][A-Za-z0-9]*(?:&[A-Z]+)?/g;

export function findTickers(title: string, known: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  const words = [...title.matchAll(TOKEN)].map(m => ({ w: m[0], from: m.index, to: m.index + m[0].length }));
  // คำอังกฤษ (ไม่ใช่ตัวเลข ไม่ใช่รหัสหุ้น) ที่ห่างกันแค่เว้นวรรคหรือขีด = วลีเดียวกัน
  const phrase = (text: string, edge: RegExp) => { const m = text.match(edge); return !!m && /[A-Za-z]/.test(m[1]) && !known.has(m[1]) && !/^Q\d$/.test(m[1]); };
  for (const { w, from, to } of words) {
    if (!known.has(w) || NEVER.has(w)) continue;
    if (w.length < 3 && !TWO.has(w)) continue;
    if (w === 'WORK' && title.slice(0, from).endsWith('B-')) continue; // "B-WORK" เป็นกองทุนคนละตัว
    if (w.length < 3 || COMMON.has(w)) {
      if (phrase(title.slice(to), /^(?: |-|–)([A-Za-z][A-Za-z0-9]*)/) || phrase(title.slice(0, from), /([A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*)(?: |-|–)$/)) continue;
      if (w === 'TOP' && /^ ?\d/.test(title.slice(to))) continue; // "TOP 10"
    }
    found.add(w);
  }
  for (const [t, re] of ALIAS_RE) if (known.has(t) && re.test(title)) found.add(t);
  return [...found];
}
