import type { Metadata } from 'next';
import { TerritoriesScreen } from '@/components/conquest/TerritoriesScreen';

export const metadata: Metadata = { title: 'Conquest Map' };

export default function TerritoriesPage() {
  return <TerritoriesScreen />;
}
