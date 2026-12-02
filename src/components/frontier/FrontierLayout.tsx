'use client';

import { usePathname } from 'next/navigation';
import { Spinner } from '@/components/ui/Spinner';
import { FrontierProvider } from '@/lib/frontier/FrontierProvider';
import { useJourneyGuard, useSession } from '@/lib/session';
import { AppShell } from './AppShell';
import { ComingSoon } from './ComingSoon';
import { navItemForPath } from './nav';
import styles from './Frontier.module.css';

export function FrontierLayout({ children }: { children: React.ReactNode }) {
  // Same gate as the lobby and the Bank: signed in, faction sworn and character chosen.
  const allowed = useJourneyGuard('lobby');
  const { profile, token } = useSession();
  const pathname = usePathname();
  const current = navItemForPath(pathname);
  const lockedItem = current?.locked ? current : undefined;

  if (!allowed || !profile || !token) {
    return (
      <div className={styles.pending}>
        <Spinner size={22} label="Loading" />
      </div>
    );
  }

  return (
    <FrontierProvider key={profile.walletAddress} profile={profile} token={token}>
      <AppShell>
        {lockedItem ? <ComingSoon item={lockedItem} /> : null}
        <div className={lockedItem ? styles.moduleOff : undefined} hidden={Boolean(lockedItem)} inert={lockedItem ? true : undefined}>
          {children}
        </div>
      </AppShell>
    </FrontierProvider>
  );
}
