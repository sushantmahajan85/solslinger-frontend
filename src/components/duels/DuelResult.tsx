'use client';

import { Avatar, frontierStyles as f } from '@/components/frontier/ui';
import { toPlayer } from '@/components/lounge/useLounge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { MEDALS } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration } from '@/lib/frontier/hooks';
import { formatCredits } from '@/lib/format';
import { TIER_LABEL, useDuelHub, type DuelResultEvent } from './DuelHub';
import styles from './Duels.module.css';

const MEDAL_NAME: Record<string, string> = {
  COLD_COCKED: MEDALS[0].name,
  UNTOUCHABLE: MEDALS[1].name,
  BLOOD_DEBT: MEDALS[2].name,
  HEADHUNTER: MEDALS[3].name,
};

/** The series outcome exactly as the server settled it, with the full pot math. */
export function DuelResult({
  result,
  rematchAt,
  now,
  onRematch,
  onClose,
}: {
  result: DuelResultEvent;
  /** When a rematch unlocks (ms); omit to hide the rematch button. */
  rematchAt?: number;
  now: number | null;
  onRematch?: () => void;
  onClose: () => void;
}) {
  const { me, acBalance } = useFrontier();
  const { myId, rivalOf } = useDuelHub();
  const rival = toPlayer(rivalOf(result));
  const cancelled = result.status === 'CANCELLED';
  const won = result.winnerId === myId;
  const pot = result.challengerStake + result.opponentStake;
  const myStake = result.challenger.id === myId ? result.challengerStake : result.opponentStake;
  const mine = (myId && result.score[myId]) || 0;
  const theirs = result.score[rival.id] ?? 0;
  const self = { name: me.username, slug: me.characterSlug, faction: me.faction };
  const them = { name: rival.username, slug: rival.characterSlug, faction: rival.faction };
  const [winner, loser] = won ? [self, them] : [them, self];
  const cooling = rematchAt !== undefined && now !== null && rematchAt > now;
  const myMedals = (result.medals ?? []).filter((m) => m.userId === myId);

  const title = cancelled
    ? 'Called off: nobody drew'
    : result.bounty
      ? result.bounty.status === 'DEFENDED'
        ? won
          ? 'Stand Your Ground'
          : 'The target stood their ground'
        : won
          ? 'Bounty claimed'
          : 'Your bounty was taken'
      : result.revenge
        ? won
          ? 'Blood Debt collected'
          : 'Revenge denied'
        : won
          ? 'Victory at high noon'
          : 'You ate the dust';

  return (
    <Dialog
      open
      onClose={onClose}
      themed={result.tier !== 'HIGH'}
      eyebrow={`${TIER_LABEL[result.tier]}${result.forfeitById ? ' · forfeit' : ''}`}
      title={title}
      footer={
        <>
          {rematchAt !== undefined && !cancelled ? (
            <Button variant="secondary" disabled={cooling} onClick={onRematch}>
              {cooling && now !== null ? `Rematch in ${formatShortDuration(rematchAt - now)}` : 'Rematch'}
            </Button>
          ) : null}
          <Button onClick={onClose}>Back to the lobby</Button>
        </>
      }
    >
      <div className={styles.result} data-high={result.tier === 'HIGH'} data-won={won}>
        {cancelled ? (
          <p className={f.note}>Neither of you fired within 15 seconds, so the series was called off and both stakes were returned.</p>
        ) : (
          <div className={styles.resultDuelists}>
            <div className={styles.resultSide} data-faction={winner.faction}>
              <Avatar slug={winner.slug} faction={winner.faction} name={winner.name} size={68} />
              <span className={styles.resultRole}>Winner</span>
              <strong>{winner.name}</strong>
            </div>
            <p className={styles.resultScore}>{won ? `${mine}–${theirs}` : `${theirs}–${mine}`}</p>
            <div className={styles.resultSide} data-faction={loser.faction} data-loser>
              <Avatar slug={loser.slug} faction={loser.faction} name={loser.name} size={68} />
              <span className={styles.resultRole}>Loser</span>
              <strong>{loser.name}</strong>
            </div>
          </div>
        )}
        {result.forfeitById ? (
          <p className={f.warning}>{result.forfeitById === myId ? 'You left the duel: automatic forfeit.' : `${rival.username} left the duel: automatic forfeit.`}</p>
        ) : null}

        <dl className={styles.potTable}>
          <div>
            <dt>Your stake</dt>
            <dd>{formatCredits(myStake)} BC</dd>
          </div>
          <div>
            <dt>Gross pot</dt>
            <dd>{formatCredits(pot)} BC</dd>
          </div>
          {!cancelled ? (
            <>
              <div>
                <dt>County Tax (10%)</dt>
                <dd>−{formatCredits(result.tax)} BC</dd>
              </div>
              <div data-tone="gold">
                <dt>Winner payout</dt>
                <dd>{formatCredits(result.payout)} BC</dd>
              </div>
            </>
          ) : null}
          {result.bounty ? (
            <div data-tone="gold">
              <dt>{result.bounty.status === 'DEFENDED' ? 'Bounty kept + 25%' : 'Bounty reward'}</dt>
              <dd>+{formatCredits(result.bounty.paid)} BC</dd>
            </div>
          ) : null}
          <div data-tone={won ? 'good' : 'bad'}>
            <dt>Your balance now</dt>
            <dd>{formatCredits(acBalance)} BC</dd>
          </div>
        </dl>
        {myMedals.length ? (
          <p className={f.note}>Medal earned: {myMedals.map((m) => MEDAL_NAME[m.medal] ?? m.medal).join(', ')}.</p>
        ) : null}
        {result.bounty?.status === 'CLAIMED' && !won ? (
          <p className={f.note}>You hold a Blood Debt: call {rival.username} out for revenge within 24 hours from the Bounty Board.</p>
        ) : null}
      </div>
    </Dialog>
  );
}
