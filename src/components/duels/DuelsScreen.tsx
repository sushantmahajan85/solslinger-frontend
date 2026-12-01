'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar, EmptyState, FactionBadge, MedalGrid, PageHeader, PlayerName, RankBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { CheckIcon, ClockIcon, PosterIcon, RevolverIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { COUNTY_TAX, DUEL_TIERS, DUEL_TIMING, REMATCH_COOLDOWN_MS, RANK_LABEL, duelMath, tierById, type DuelTierId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatAgo, formatShortDuration, randomBetween, useNow } from '@/lib/frontier/hooks';
import { playerById, type MockPlayer } from '@/lib/frontier/mock';
import { formatCredits } from '@/lib/format';
import { DuelResult } from './DuelResult';
import { QuickDraw, type SeriesResult } from './QuickDraw';
import { AntiRiggingRules } from './Rules';
import styles from './Duels.module.css';

type InviteState = 'review' | 'sent' | 'accepted' | 'declined';

function ChallengeDialog({
  opponent,
  tierId,
  onTier,
  onClose,
  onAccepted,
  cooldownLeft,
}: {
  opponent: MockPlayer;
  tierId: DuelTierId;
  onTier: (id: DuelTierId) => void;
  onClose: () => void;
  onAccepted: () => void;
  /** Milliseconds left on the rematch cooldown with this opponent. */
  cooldownLeft: number;
}) {
  const { acBalance } = useFrontier();
  const [state, setState] = useState<InviteState>('review');
  const timer = useRef<number | null>(null);
  const tier = tierById(tierId);
  const math = duelMath(tier.stake);
  const iCan = acBalance >= tier.stake;
  const theyCan = opponent.acBalance >= tier.stake;

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const send = () => {
    setState('sent');
    // Prototype: the opponent answers on their own; low-balance or busy players sometimes pass.
    const accepts = Math.random() > 0.15;
    timer.current = window.setTimeout(() => {
      setState(accepts ? 'accepted' : 'declined');
      if (accepts) timer.current = window.setTimeout(onAccepted, 900);
    }, randomBetween(DUEL_TIMING.opponentAcceptMs));
  };

  return (
    <Dialog
      open
      onClose={onClose}
      locked={state === 'sent' || state === 'accepted'}
      themed
      eyebrow="Duel challenge"
      title={`Call out ${opponent.username}`}
      footer={
        state === 'review' ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={<RevolverIcon size={16} />} disabled={!iCan || !theyCan || cooldownLeft > 0} onClick={send}>
              Confirm challenge
            </Button>
          </>
        ) : state === 'declined' ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => setState('review')}>Try again</Button>
          </>
        ) : null
      }
    >
      <div className={styles.challengeHead} data-faction={opponent.faction}>
        <Avatar slug={opponent.characterSlug} faction={opponent.faction} name={opponent.username} size={64} />
        <div className={f.stackSm}>
          <strong>{opponent.username}</strong>
          <div className={f.row}>
            <FactionBadge faction={opponent.faction} />
            <RankBadge rank={opponent.rank} />
          </div>
        </div>
      </div>

      <fieldset className={styles.tierMini} disabled={state !== 'review'}>
        <legend className={f.fieldLabel}>Wager</legend>
        {DUEL_TIERS.map((t) => (
          <label key={t.id} data-checked={t.id === tierId}>
            <input type="radio" name="challenge-tier" className="visually-hidden" checked={t.id === tierId} onChange={() => onTier(t.id)} />
            <span>{t.name}</span>
            <strong>{formatCredits(t.stake)} AC</strong>
          </label>
        ))}
      </fieldset>

      <dl className={styles.potTable}>
        <div>
          <dt>Required from each of you</dt>
          <dd>{formatCredits(tier.stake)} AC</dd>
        </div>
        <div>
          <dt>Gross pot</dt>
          <dd>{formatCredits(math.pot)} AC</dd>
        </div>
        <div>
          <dt>County Tax ({COUNTY_TAX * 100}%)</dt>
          <dd>−{formatCredits(math.tax)} AC</dd>
        </div>
        <div data-tone="gold">
          <dt>Winner receives</dt>
          <dd>{formatCredits(math.payout)} AC</dd>
        </div>
      </dl>
      {cooldownLeft > 0 ? (
        <p className={f.warning}>
          Rematch cooldown with {opponent.username}: {formatShortDuration(cooldownLeft)} left. Same pair, 90 minutes between series.
        </p>
      ) : null}
      {!iCan ? <p className={f.warning}>You hold {formatCredits(acBalance)} AC. This tier needs {formatCredits(tier.stake)} AC.</p> : null}
      {iCan && !theyCan ? <p className={f.warning}>{opponent.username} cannot cover this stake. Pick a smaller tier.</p> : null}

      {state === 'sent' ? (
        <p className={styles.inviteLine} role="status">
          <Spinner size={16} /> Invitation sent. Waiting for {opponent.username} to answer…
        </p>
      ) : null}
      {state === 'accepted' ? (
        <p className={styles.inviteLine} data-tone="good" role="status">
          <CheckIcon size={16} /> {opponent.username} accepted. Walk out to the street…
        </p>
      ) : null}
      {state === 'declined' ? (
        <p className={styles.inviteLine} data-tone="bad" role="status">
          {opponent.username} declined the challenge.
        </p>
      ) : null}
    </Dialog>
  );
}

const hashOpponent = () => {
  if (typeof window === 'undefined') return null;
  const match = window.location.hash.match(/^#challenge-(pl-\d+)$/);
  return match ? match[1] : null;
};

export function DuelsScreen() {
  const { me, players, acBalance, state, recordDuel, startCooldown } = useFrontier();
  const now = useNow(1000);
  const [tierId, setTierId] = useState<DuelTierId>('street');
  const [challenge, setChallenge] = useState<string | null>(hashOpponent);
  const [duel, setDuel] = useState<{ opponentId: string; tierId: DuelTierId } | null>(null);
  const [result, setResult] = useState<{ opponentId: string; tierId: DuelTierId; result: SeriesResult } | null>(null);

  const tier = tierById(tierId);
  const available = players.filter((p) => p.online);
  const cooldownOf = (id: string) => state.cooldowns[id] ?? 0;
  const activeCooldowns = now ? Object.entries(state.cooldowns).filter(([id, until]) => until > now && players.some((p) => p.id === id)) : [];
  const challengePlayer = challenge ? playerById(challenge) : null;

  const finish = (opponentId: string, id: DuelTierId, series: SeriesResult) => {
    const { stake, payout } = duelMath(tierById(id).stake);
    recordDuel({ opponentId, tier: id, won: series.won, score: `${series.score[0]}–${series.score[1]}`, kind: 'duel' }, stake, payout);
    startCooldown(opponentId);
    setDuel(null);
    setResult({ opponentId, tierId: id, result: series });
  };

  return (
    <div className={f.stack}>
      <PageHeader
        eyebrow="Module 2 · High Noon Duels"
        title="The Duel Lobby"
        description="Best two of three quick-draws. Both outlaws put up the stake, the county takes its cut, the faster hand takes the rest."
        actions={
          <Link href="/bounties" className={styles.headerLink}>
            <PosterIcon size={16} /> Bounty Board
          </Link>
        }
      />

      <dl className={f.stats}>
        <div className={f.stat}>
          <dt>Your rank</dt>
          <dd>{RANK_LABEL[me.rank]}</dd>
        </div>
        <div className={f.stat}>
          <dt>Alpha Credits</dt>
          <dd>{formatCredits(acBalance)}</dd>
        </div>
        <div className={f.stat}>
          <dt>Win streak</dt>
          <dd>{state.streak}</dd>
        </div>
        <div className={f.stat}>
          <dt>Invitation</dt>
          <dd className={styles.statSmall}>{challengePlayer ? `Calling out ${challengePlayer.username}` : duel ? 'In a duel' : 'None open'}</dd>
        </div>
        <div className={f.stat}>
          <dt>Cooldowns</dt>
          <dd className={styles.statSmall}>{activeCooldowns.length ? `${activeCooldowns.length} active` : 'None'}</dd>
        </div>
      </dl>

      <section aria-labelledby="tiers-title" className={f.stack}>
        <h2 id="tiers-title" className={f.panelTitle}>
          Choose your wager
        </h2>
        <div className={styles.tiers} role="radiogroup" aria-labelledby="tiers-title">
          {DUEL_TIERS.map((t) => {
            const math = duelMath(t.stake);
            const affordable = acBalance >= t.stake;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={t.id === tierId}
                className={styles.tier}
                data-tier={t.id}
                onClick={() => setTierId(t.id)}
              >
                <span className={styles.tierName}>{t.name}</span>
                <span className={styles.tierBlurb}>{t.blurb}</span>
                <dl className={styles.tierMath}>
                  <div>
                    <dt>Stake / player</dt>
                    <dd>{formatCredits(t.stake)} AC</dd>
                  </div>
                  <div>
                    <dt>Gross pot</dt>
                    <dd>{formatCredits(math.pot)} AC</dd>
                  </div>
                  <div>
                    <dt>County Tax</dt>
                    <dd>−{formatCredits(math.tax)}</dd>
                  </div>
                  <div data-tone="gold">
                    <dt>Winner gets</dt>
                    <dd>{formatCredits(math.payout)} AC</dd>
                  </div>
                </dl>
                <span className={styles.tierFoot} data-ok={affordable}>
                  {affordable ? 'You can cover this stake' : `You need ${formatCredits(t.stake - acBalance)} more AC`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className={f.split}>
        <section className={f.panel} aria-labelledby="available-title">
          <div className={f.panelHead}>
            <h2 id="available-title" className={f.panelTitle}>
              Outlaws on the street
            </h2>
            <span className={f.chip}>
              {tier.name} · {formatCredits(tier.stake)} AC
            </span>
          </div>
          {available.length ? (
            <ul className={styles.opponents}>
              {available.map((player) => {
                const until = cooldownOf(player.id);
                const cooling = now !== null && until > now;
                const covers = player.acBalance >= tier.stake;
                return (
                  <li key={player.id} data-faction={player.faction}>
                    <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={40} />
                    <div className={styles.opponentInfo}>
                      <PlayerName name={player.username} verified={player.verified} yellowBellyUntil={state.yellowBelly[player.id]} now={now} />
                      <span className={styles.opponentMeta}>
                        <FactionBadge faction={player.faction} compact />
                        <RankBadge rank={player.rank} />
                        <span className={f.fine}>{formatCredits(player.acBalance)} AC</span>
                      </span>
                    </div>
                    {cooling && now !== null ? (
                      <span className={styles.cooldown}>
                        <ClockIcon size={14} /> {formatShortDuration(until - now)}
                      </span>
                    ) : (
                      <Button
                        variant={covers && acBalance >= tier.stake ? 'primary' : 'secondary'}
                        disabled={!covers || acBalance < tier.stake}
                        onClick={() => setChallenge(player.id)}
                        aria-label={`Challenge ${player.username}`}
                        title={!covers ? `${player.username} cannot cover ${formatCredits(tier.stake)} AC` : undefined}
                      >
                        {covers ? 'Challenge' : "Can't cover"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="The street is empty" message="Nobody is online right now. Check back after supper." />
          )}
        </section>

        <div className={f.stack}>
          <section className={f.panel} aria-labelledby="history-title">
            <h2 id="history-title" className={f.panelSubtitle}>
              Recent duels
            </h2>
            {state.duels.length ? (
              <ul className={styles.history}>
                {state.duels.slice(0, 8).map((d) => {
                  const opponent = playerById(d.opponentId);
                  return (
                    <li key={d.id} data-won={d.won}>
                      <span className={styles.historyMark}>{d.won ? 'W' : 'L'}</span>
                      <span className={styles.historyBody}>
                        <strong>{opponent?.username ?? 'Unknown'}</strong>
                        <span className={f.fine}>
                          {tierById(d.tier).name}
                          {d.kind !== 'duel' ? ` · ${d.kind === 'revenge' ? 'Revenge' : 'Bounty'}` : ''} · {now ? formatAgo(now - d.at) : ''}
                        </span>
                      </span>
                      <span className={f.number}>{d.score}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={f.fine}>No duels yet.</p>
            )}
          </section>
          <AntiRiggingRules />
        </div>
      </div>

      <section className={f.stack} aria-labelledby="medals-title">
        <h2 id="medals-title" className={f.panelTitle}>
          Combat medals
        </h2>
        <MedalGrid />
      </section>

      {challengePlayer ? (
        <ChallengeDialog
          opponent={challengePlayer}
          tierId={tierId}
          onTier={setTierId}
          cooldownLeft={now ? Math.max(0, cooldownOf(challengePlayer.id) - now) : 0}
          onClose={() => {
            setChallenge(null);
            if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
          }}
          onAccepted={() => {
            setDuel({ opponentId: challengePlayer.id, tierId });
            setChallenge(null);
          }}
        />
      ) : null}

      {duel ? (
        <QuickDraw
          opponent={playerById(duel.opponentId)!}
          stake={tierById(duel.tierId).stake}
          tierName={tierById(duel.tierId).name}
          highRoller={duel.tierId === 'high'}
          onFinish={(series) => finish(duel.opponentId, duel.tierId, series)}
        />
      ) : null}

      {result ? (
        <DuelResult
          result={result.result}
          opponent={playerById(result.opponentId)!}
          stake={tierById(result.tierId).stake}
          tierName={tierById(result.tierId).name}
          highRoller={result.tierId === 'high'}
          now={now}
          rematchAt={(state.cooldowns[result.opponentId] ?? 0) || (now ?? 0) + REMATCH_COOLDOWN_MS}
          onRematch={() => {
            setResult(null);
            setChallenge(result.opponentId);
          }}
          onClose={() => setResult(null)}
        />
      ) : null}
    </div>
  );
}

