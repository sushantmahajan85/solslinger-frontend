import type { Metadata } from 'next';
import { LoungeScreen } from '@/components/lounge/LoungeScreen';

export const metadata: Metadata = { title: 'Live Lounge' };

export default function LoungePage() {
  return <LoungeScreen />;
}
