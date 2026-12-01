import type { Metadata } from 'next';
import { BountiesScreen } from '@/components/duels/BountiesScreen';

export const metadata: Metadata = { title: 'Bounty Board' };

export default function BountiesPage() {
  return <BountiesScreen />;
}
