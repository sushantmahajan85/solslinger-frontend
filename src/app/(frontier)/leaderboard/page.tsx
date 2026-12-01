import type { Metadata } from 'next';
import { LeaderboardScreen } from '@/components/conquest/LeaderboardScreen';

export const metadata: Metadata = { title: 'Daily Leaderboard' };

export default function LeaderboardPage() {
  return <LeaderboardScreen />;
}
