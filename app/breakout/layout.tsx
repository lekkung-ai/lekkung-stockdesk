import type { Metadata } from 'next';
import MarketLightBarServer from '@/components/MarketLightBarServer';

export const metadata: Metadata = { title: 'Breakout Setup' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarketLightBarServer />
      {children}
    </>
  );
}
