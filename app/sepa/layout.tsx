import type { Metadata } from 'next';
import MarketLightBarServer from '@/components/MarketLightBarServer';

export const metadata: Metadata = { title: 'SEPA Trend Template' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarketLightBarServer />
      {children}
    </>
  );
}
