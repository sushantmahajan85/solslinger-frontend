'use client';

import { Spinner } from '@/components/ui/Spinner';
import { FrontierProvider } from '@/lib/frontier/FrontierProvider';
import { useJourneyGuard, useSession } from '@/lib/session';
import { AppShell } from './AppShell';
import styles from './Frontier.module.css';

export function FrontierLayout({ children }: { children: React.ReactNode }) {
  // Same gate as the lobby and the Bank: signed in, faction sworn and character chosen.
  const allowed = useJourneyGuard('lobby');
  const { profile, token } = useSession();

  if (!allowed || !profile || !token) {
    return (
      <div className={styles.pending}>
        <Spinner size={22} label="Loading" />
      </div>
    );
  }

  return (
    <FrontierProvider key={profile.walletAddress} profile={profile} token={token}>
      <AppShell>{children}</AppShell>
    </FrontierProvider>
  );
}
