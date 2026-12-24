import { ALL_SET_TICKERS } from '@/lib/setTickers';
import CalculatorClient from './CalculatorClient';

// หน้า static ○ — server ส่งแค่รายชื่อหุ้นสำหรับช่องเติมคำ
export default function CalculatorPage() {
  return <CalculatorClient tickers={ALL_SET_TICKERS} />;
}
