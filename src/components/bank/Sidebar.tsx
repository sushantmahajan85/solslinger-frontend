'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { StatusIndicator } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { formatCountdown, formatCredits } from '@/lib/format';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

const DAY_MS = 86_400_000;

const titleCase = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

function Countdown({ until, onDone }: { until: string; onDone: () => void }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let done = false;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (!done && current >= Date.parse(until)) {
        done = true;
        onDone();
      }
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [until, onDone]);

  const remaining = now === null ? null : Math.max(0, Date.parse(until) - now);
  return (
    <div className={styles.countdown}>
      <p className={styles.countdownRow}>
        <span>Next drop in</span>
        <strong className={styles.clock}>{remaining === null ? '--:--:--' : formatCountdown(remaining)}</strong>
      </p>
      <div className={styles.track} aria-hidden="true">
        <span style={{ width: `${remaining === null ? 0 : 100 - Math.min(100, (remaining / DAY_MS) * 100)}%` }} />
      </div>
    </div>
  );
}

/** Balance, daily drop and rank ladder: visible on every tab. */
export function Sidebar({ data, token, refresh }: { data: BankData; token: string; refresh: () => Promise<void> }) {
  const { wallet, drop, dropTable } = data.summary;
  const toast = useToast();
  const [claiming, setClaiming] = useState(false);
  const myRank = dropTable.findIndex((row) => row.rank === drop.rank);

  const claim = async () => {
    setClaiming(true);
    try {
      const { claimed } = await api.claimDailyDrop(token);
      toast.show({ tone: 'success', title: `${formatCredits(claimed)} AC collected` });
    } catch (err) {
      toast.show({ tone: 'error', title: 'Drop not collected', message: (err as Error).message });
    } finally {
      await refresh();
      setClaiming(false);
    }
  };

  return (
    <aside className={styles.sidebar} aria-label="Your credits">
      <section className={`${styles.card} ${styles.balanceCard}`} aria-labelledby="balance-heading">
        <h2 id="balance-heading" className={styles.overline}>
          Alpha Credits
        </h2>
        <p className={styles.balance}>
          {formatCredits(wallet.balance)} <span className={styles.unit}>AC</span>
        </p>
        <StatusIndicator tone={wallet.reconciled ? 'success' : 'error'}>
          {wallet.reconciled
            ? `Matches the ledger (${wallet.ledgerEntries} entries)`
            : `Ledger sum is ${formatCredits(wallet.ledgerSum)} AC — does not match`}
        </StatusIndicator>
      </section>

      <section className={styles.card} aria-labelledby="drop-heading">
        <div className={styles.cardHead}>
          <h2 id="drop-heading" className={styles.cardTitle}>
            Daily drop
          </h2>
          <strong className={styles.chip}>+{formatCredits(drop.amount)} AC</strong>
        </div>
        {drop.claimable ? (
          <Button onClick={() => void claim()} loading={claiming} loadingLabel="Collecting" fullWidth>
            Collect today’s drop
          </Button>
        ) : (
          <p className={styles.note}>
            {drop.blocked === 'FIRST_DAY'
              ? 'Day 1 is covered by your signup grant and welcome bonus.'
              : 'Today’s drop is collected.'}
          </p>
        )}
        {drop.nextClaimAt ? <Countdown until={drop.nextClaimAt} onDone={refresh} /> : null}
        <p className={styles.fine}>One per wallet per day (UTC), from Day 2.</p>
      </section>

      <section className={styles.card} aria-labelledby="ranks-heading">
        <div className={styles.cardHead}>
          <h2 id="ranks-heading" className={styles.cardTitle}>
            Rank ladder
          </h2>
          <span className={styles.fine}>Daily drop</span>
        </div>
        <ol className={styles.ranks}>
          {dropTable.map((row, index) => {
            const state = index < myRank ? 'passed' : index === myRank ? 'current' : 'locked';
            return (
              <li key={row.rank} data-state={state} aria-current={state === 'current' ? 'true' : undefined}>
                <span className={styles.diamond} aria-hidden="true" />
                <span className={styles.rankName}>
                  {titleCase(row.rank)}
                  {state === 'current' ? <span className={styles.you}>You</span> : null}
                </span>
                <span className={styles.number}>{formatCredits(row.amount)} AC</span>
              </li>
            );
          })}
        </ol>
      </section>
    </aside>
  );
}
