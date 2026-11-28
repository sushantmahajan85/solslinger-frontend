'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { formatCredits } from '@/lib/format';
import { useSession } from '@/lib/session';
import type { WalletSummary } from '@/lib/types';
import styles from './Lobby.module.css';

/** Alpha Credits in the lobby HUD; the way into the Bank. */
export function CreditsChip() {
  const { token } = useSession();
  const [summary, setSummary] = useState<WalletSummary | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .wallet(token)
      .then((next) => {
        if (!cancelled) setSummary(next);
      })
      // The link still works without a balance; the Bank shows the error itself.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <Link href="/bank" className={styles.credits}>
      <span className={styles.creditsText}>
        <span className={styles.creditsAmount}>
          {summary ? `${formatCredits(summary.wallet.balance)} AC` : 'The Bank'}
        </span>
        <span className={styles.creditsHint}>{summary?.drop.claimable ? 'Daily drop ready' : 'Open the Bank'}</span>
      </span>
      {summary?.drop.claimable ? <span className={styles.creditsDot} aria-hidden="true" /> : null}
    </Link>
  );
}
