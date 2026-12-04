'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { LockIcon } from '@/components/ui/Icons';
import { StatusIndicator } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { formatCountdown, formatCredits } from '@/lib/format';
import { useReducedMotion } from '@/lib/useReducedMotion';
import type { BankData } from './useBankData';
import styles from './Vault.module.css';

const DAY_MS = 86_400_000;
const OPENING_MS = 1_900;

const titleCase = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
const around = (count: number) => Array.from({ length: count }, (_, i) => (360 / count) * i);

/** A round steel door with a turning wheel, drawn in SVG. Purely decorative. */
function VaultDoor() {
  return (
    <svg viewBox="0 0 400 400" className={styles.door} aria-hidden="true">
      <defs>
        <radialGradient id="vault-steel" cx="36%" cy="28%" r="80%">
          <stop offset="0" stopColor="#7d766a" />
          <stop offset="0.45" stopColor="#3d3831" />
          <stop offset="1" stopColor="#14110d" />
        </radialGradient>
        <linearGradient id="vault-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dfa4" />
          <stop offset="0.45" stopColor="#b48a45" />
          <stop offset="1" stopColor="#5a3f18" />
        </linearGradient>
      </defs>
      {around(12).map((angle) => (
        <rect key={angle} x="188" y="4" width="24" height="44" rx="5" fill="url(#vault-brass)" transform={`rotate(${angle} 200 200)`} className={styles.bolt} />
      ))}
      <circle cx="200" cy="200" r="176" fill="url(#vault-steel)" stroke="#0a0806" strokeWidth="6" />
      <circle cx="200" cy="200" r="160" fill="none" stroke="url(#vault-brass)" strokeWidth="5" />
      {around(24).map((angle) => (
        <circle key={angle} cx="200" cy="54" r="5" fill="#a08a62" stroke="#15110b" strokeWidth="2" transform={`rotate(${angle} 200 200)`} />
      ))}
      <circle cx="200" cy="200" r="124" fill="url(#vault-steel)" stroke="#0a0806" strokeWidth="4" />
      <g className={styles.dial}>
        {around(60).map((angle, i) => (
          <line key={angle} x1="200" y1="84" x2="200" y2={i % 5 ? 92 : 101} stroke="#d8bd80" strokeWidth={i % 5 ? 1.5 : 3} transform={`rotate(${angle} 200 200)`} />
        ))}
      </g>
      <g className={styles.wheel}>
        {around(5).map((angle) => (
          <g key={angle} transform={`rotate(${angle} 200 200)`}>
            <rect x="192" y="110" width="16" height="90" rx="8" fill="url(#vault-brass)" />
            <circle cx="200" cy="112" r="15" fill="url(#vault-brass)" stroke="#2a1c08" strokeWidth="2" />
          </g>
        ))}
        <circle cx="200" cy="200" r="34" fill="url(#vault-brass)" stroke="#2a1c08" strokeWidth="3" />
        <circle cx="200" cy="200" r="14" fill="#1a130a" />
      </g>
    </svg>
  );
}

/** The closed vault shown while the ledger loads; it swings open once `open` is set. */
export function VaultEntrance({ open, onSkip }: { open: boolean; onSkip: () => void }) {
  return (
    <div className={styles.entrance} data-open={open} onClick={open ? onSkip : undefined}>
      <div className={styles.frame}>
        <div className={styles.glow} />
        <VaultDoor />
      </div>
      <p className={styles.entranceText} role="status">
        {open ? 'Vault open' : 'Opening your vault…'}
      </p>
    </div>
  );
}

/** Remembers for the visit that the door has already been opened. */
let doorOpened = false;

/** True once the page may be shown: the data is in and the door has finished opening. */
export function useVaultDoor(ready: boolean) {
  const reducedMotion = useReducedMotion();
  const [inside, setInside] = useState(doorOpened);
  const enter = useCallback(() => {
    doorOpened = true;
    setInside(true);
  }, []);

  useEffect(() => {
    if (!ready || inside) return;
    const timer = window.setTimeout(enter, reducedMotion ? 0 : OPENING_MS);
    return () => window.clearTimeout(timer);
  }, [ready, inside, reducedMotion, enter]);

  return { inside: ready && inside, enter };
}

/** Rolls up to the amount, like coins being counted out. */
function Counted({ value }: { value: number }) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(reducedMotion ? value : 0);
  const from = useRef(0);

  useEffect(() => {
    const begin = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = reducedMotion ? 1 : Math.min(1, Math.max(0, (now - begin) / 1100));
      const next = Math.round(origin + (value - origin) * (1 - (1 - t) ** 3));
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // Animation frames stop in hidden tabs; make sure the true figure still lands.
    const settle = window.setTimeout(() => setShown(value), 1500);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [value, reducedMotion]);

  return (
    <>
      <span aria-hidden="true">{formatCredits(shown)}</span>
      <span className="visually-hidden">{formatCredits(value)}</span>
    </>
  );
}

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
      <p>
        <span>Time lock</span>
        <strong>{remaining === null ? '--:--:--' : formatCountdown(remaining)}</strong>
      </p>
      <div className={styles.track} aria-hidden="true">
        <span style={{ width: `${remaining === null ? 0 : 100 - Math.min(100, (remaining / DAY_MS) * 100)}%` }} />
      </div>
    </div>
  );
}

/** Balance, daily drop and rank ladder: visible above every tab. */
export function VaultHero({ data, token, refresh }: { data: BankData; token: string; refresh: () => Promise<void> }) {
  const { wallet, drop, dropTable } = data.summary;
  const stacked = drop.days?.length ?? 1;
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
    <aside className={styles.hero} aria-label="Your credits">
      <section className={styles.vault} aria-labelledby="balance-heading">
        <div className={styles.vaultDoor}>
          <div className={styles.glow} aria-hidden="true" />
          <VaultDoor />
        </div>
        <div className={styles.vaultText}>
          <h2 id="balance-heading" className={styles.overline}>
            In your vault
          </h2>
          <p className={styles.balance}>
            <Counted value={wallet.balance} /> <span>AC</span>
          </p>
          <StatusIndicator tone={wallet.reconciled ? 'success' : 'error'}>
            {wallet.reconciled
              ? `Matches the ledger (${wallet.ledgerEntries} entries)`
              : `Ledger sum is ${formatCredits(wallet.ledgerSum)} AC — does not match`}
          </StatusIndicator>
          <div className={styles.bars} aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} />
            ))}
          </div>
        </div>
      </section>

      <section className={styles.strongbox} data-ready={drop.claimable} aria-labelledby="drop-heading">
        <div className={styles.lid} aria-hidden="true">
          <span className={styles.lock}>
            <LockIcon size={20} />
          </span>
        </div>
        <div className={styles.boxBody}>
          <div className={styles.boxHead}>
            <h2 id="drop-heading" className={styles.overline}>
              Daily drop
            </h2>
            <strong className={styles.dropAmount}>+{formatCredits(drop.amount)} AC</strong>
          </div>
          {drop.claimable && stacked > 1 ? (
            <p className={styles.note}>
              {stacked} days stacked · {formatCredits(drop.perDay ?? drop.amount / stacked)} AC each
            </p>
          ) : null}
          {drop.claimable ? (
            <Button onClick={() => void claim()} loading={claiming} loadingLabel="Collecting" fullWidth>
              {stacked > 1 ? `Collect ${stacked} days` : 'Collect today’s drop'}
            </Button>
          ) : (
            <p className={styles.note}>
              {drop.blocked === 'FIRST_DAY'
                ? 'Day 1 is covered by your signup grant and welcome bonus.'
                : 'Today’s drop is collected.'}
            </p>
          )}
          {drop.nextClaimAt ? <Countdown until={drop.nextClaimAt} onDone={refresh} /> : null}
          <p className={styles.fine}>One per wallet per day (UTC), from Day 2. Missed days stack until you collect.</p>
        </div>
      </section>

      <section className={styles.ladder} aria-labelledby="ranks-heading">
        <h2 id="ranks-heading" className={styles.overline}>
          Rank ladder · daily drop
        </h2>
        <ol>
          {dropTable.map((row, index) => {
            const state = index < myRank ? 'passed' : index === myRank ? 'current' : 'locked';
            return (
              <li key={row.rank} data-state={state} aria-current={state === 'current' ? 'true' : undefined}>
                <span className={styles.seal} aria-hidden="true">
                  {row.rank.charAt(0)}
                </span>
                <span className={styles.rankName}>{titleCase(row.rank)}</span>
                <span className={styles.rankDrop}>{formatCredits(row.amount)} AC</span>
                {state === 'current' ? <span className={styles.you}>You</span> : null}
              </li>
            );
          })}
        </ol>
      </section>
    </aside>
  );
}
