import type { Metadata } from 'next';
import { DuelsScreen } from '@/components/duels/DuelsScreen';

export const metadata: Metadata = { title: 'High Noon Duels' };

export default function DuelsPage() {
  return <DuelsScreen />;
}
