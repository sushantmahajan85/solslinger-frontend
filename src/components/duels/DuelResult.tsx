'use client';

import { Avatar, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { COUNTY_TAX, duelMath } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration } from '@/lib/frontier/hooks';
import type { MockPlayer } from '@/lib/frontier/mock';
import { formatCredits } from '@/lib/format';
import type { SeriesResult } from './QuickDraw';
import styles from './Duels.module.css';

export interface ResultExtra {
  label: string;
  value: string;
  tone?: 'gold' | 'good' | 'bad';
}

/** Series outcome with the full pot math. High-Roller results get the gold treatment. */
export function DuelResult({
  result,
  opponent,
  stake,
  tierName,
  highRoller,
  title,
  extras = [],
  note,
  rematchAt,
  now,
  onRematch,
  onClose,
}: {
  result: SeriesResult;
  opponent: MockPlayer;
  stake: number;
  tierName: string;
  highRoller?: boolean;
  /** Overrides the headline, e.g. "Stand Your Ground". */
  title?: string;
  extras?: ResultExtra[];
  note?: React.ReactNode;
  /** When the rematch unlocks; omit to hide the rematch button. */
  rematchAt?: number;
  now: number | null;
  onRematch?: () => void;
  onClose: () => void;
}) {
  const { me, acBalance } = useFrontier();
  const { pot, tax, payout } = duelMath(stake);
  const winner = result.won ? { name: me.username, slug: me.characterSlug, faction: me.faction } : { name: opponent.username, slug: opponent.characterSlug, faction: opponent.faction };
  const loser = result.won ? { name: opponent.username, slug: opponent.characterSlug, faction: opponent.faction } : { name: me.username, slug: me.characterSlug, faction: me.faction };
  const cooling = rematchAt !== undefined && now !== null && rematchAt > now;

  return (
    <Dialog
      open
      onClose={onClose}
      themed={!highRoller}
      eyebrow={`${tierName}${result.forfeit ? ' · forfeit' : ''}`}
      title={title ?? (result.won ? 'Victory at high noon' : 'You ate the dust')}
      footer={
        <>
          {rematchAt !== undefined ? (
            <Button variant="secondary" disabled={cooling} onClick={onRematch}>
              {cooling && now !== null ? `Rematch in ${formatShortDuration(rematchAt - now)}` : 'Rematch'}
            </Button>
          ) : null}
          <Button onClick={onClose}>Back to the lobby</Button>
        </>
      }
    >
      <div className={styles.result} data-high={highRoller} data-won={result.won}>
        <div className={styles.resultDuelists}>
          <div className={styles.resultSide} data-faction={winner.faction}>
            <Avatar slug={winner.slug} faction={winner.faction} name={winner.name} size={68} />
            <span className={styles.resultRole}>Winner</span>
            <strong>{winner.name}</strong>
          </div>
          <p className={styles.resultScore}>
            {result.score[0]}–{result.score[1]}
          </p>
          <div className={styles.resultSide} data-faction={loser.faction} data-loser>
            <Avatar slug={loser.slug} faction={loser.faction} name={loser.name} size={68} />
            <span className={styles.resultRole}>Loser</span>
            <strong>{loser.name}</strong>
          </div>
        </div>
        {result.forfeit ? (
          <p className={f.warning}>{result.forfeit === 'timeout' ? 'Round timed out (15 s): automatic forfeit.' : 'You left the duel: automatic forfeit.'}</p>
        ) : null}

        <dl className={styles.potTable}>
          <div>
            <dt>Stake (each)</dt>
            <dd>{formatCredits(stake)} BC</dd>
          </div>
          <div>
            <dt>Gross pot</dt>
            <dd>{formatCredits(pot)} BC</dd>
          </div>
          <div>
            <dt>County Tax ({COUNTY_TAX * 100}%)</dt>
            <dd>−{formatCredits(tax)} BC</dd>
          </div>
          <div data-tone="gold">
            <dt>Winner payout</dt>
            <dd>{formatCredits(payout)} BC</dd>
          </div>
          {extras.map((extra) => (
            <div key={extra.label} data-tone={extra.tone}>
              <dt>{extra.label}</dt>
              <dd>{extra.value}</dd>
            </div>
          ))}
          <div data-tone={result.won ? 'good' : 'bad'}>
            <dt>Your balance after</dt>
            <dd>{formatCredits(acBalance)} BC</dd>
          </div>
        </dl>
        {note}
      </div>
    </Dialog>
  );
}
