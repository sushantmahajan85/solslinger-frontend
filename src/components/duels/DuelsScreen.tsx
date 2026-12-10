'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Avatar, FactionBadge, MedalGrid, PageHeader, RankBadge, Tabs, tabPanelProps, frontierStyles as f, type TabDef } from '@/components/frontier/ui';
import { toPlayer, type LoungePlayer } from '@/components/lounge/useLounge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { PosterIcon, RevolverIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { COUNTY_TAX, DUEL_TIERS, MEDALS, duelMath, tierById, type DuelTierId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatAgo, formatShortDuration, useNow } from '@/lib/frontier/hooks';
import { formatCredits } from '@/lib/format';
import type { DuelLobby, DuelSeriesCard } from '@/lib/types';
import { TIER_LABEL, useDuelHub } from './DuelHub';
import { DuelResult } from './DuelResult';
import { DuelArena, FaceOff, StreetLineup } from './FaceOff';
import { QuickDraw } from './QuickDraw';
import { AntiRiggingRules } from './Rules';
import { useOnlinePlayers } from './useOnlinePlayers';
import styles from './Duels.module.css';

const SERVER_TIER: Record<DuelTierId, DuelSeriesCard['tier']> = { street: 'STREET', saloon: 'SALOON', high: 'HIGH' };

function ChallengeDialog({
  opponent,
  tierId,
  onTier,
  onClose,
  cooldownLeft,
}: {
  opponent: LoungePlayer;
  tierId: DuelTierId;
  onTier: (id: DuelTierId) => void;
  onClose: () => void;
  /** Milliseconds left on the rematch cooldown with this opponent. */
  cooldownLeft: number;
}) {
  const { acBalance } = useFrontier();
  const { challenge, outgoing, decline } = useDuelHub();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const tier = tierById(tierId);
  const math = duelMath(tier.stake);
  const iCan = acBalance >= tier.stake;
  const waiting = outgoing && outgoing.opponent.id === opponent.id ? outgoing : null;

  const send = async () => {
    setSending(true);
    try {
      await challenge(opponent.id, SERVER_TIER[tierId]);
    } catch (err) {
      toast.show({ tone: 'error', title: 'Challenge not sent', message: (err as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      locked={sending}
      themed
      eyebrow="Duel challenge"
      title={`Call out ${opponent.username}`}
      footer={
        waiting ? (
          <Button variant="ghost" onClick={() => void decline(waiting.id).catch(() => undefined)}>
            Withdraw challenge
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button icon={<RevolverIcon size={16} />} loading={sending} disabled={!iCan || cooldownLeft > 0} onClick={() => void send()}>
              Confirm challenge
            </Button>
          </>
        )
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

      <fieldset className={styles.tierMini} disabled={Boolean(waiting)}>
        <legend className={f.fieldLabel}>Wager</legend>
        {DUEL_TIERS.map((t) => (
          <label key={t.id} data-checked={t.id === tierId}>
            <input type="radio" name="challenge-tier" className="visually-hidden" checked={t.id === tierId} onChange={() => onTier(t.id)} />
            <span>{t.name}</span>
            <strong>{formatCredits(t.stake)} BC</strong>
          </label>
        ))}
      </fieldset>

      <dl className={styles.potTable}>
        <div>
          <dt>Required from each of you</dt>
          <dd>{formatCredits(tier.stake)} BC</dd>
        </div>
        <div>
          <dt>Gross pot</dt>
          <dd>{formatCredits(math.pot)} BC</dd>
        </div>
        <div>
          <dt>County Tax ({COUNTY_TAX * 100}%)</dt>
          <dd>−{formatCredits(math.tax)} BC</dd>
        </div>
        <div data-tone="gold">
          <dt>Winner receives</dt>
          <dd>{formatCredits(math.payout)} BC</dd>
        </div>
      </dl>
      {cooldownLeft > 0 ? (
        <p className={f.warning}>
          Rematch cooldown with {opponent.username}: {formatShortDuration(cooldownLeft)} left. Same pair, 90 minutes between series.
        </p>
      ) : null}
      {!iCan ? <p className={f.warning}>You hold {formatCredits(acBalance)} BC. This tier needs {formatCredits(tier.stake)} BC.</p> : null}
      <p className={f.fine}>Both stakes go into escrow when they accept. If they cannot cover the stake, the server says so.</p>

      {waiting ? (
        <p className={styles.inviteLine} role="status">
          <Spinner size={16} /> Challenge sent. Waiting for {opponent.username} to answer…
        </p>
      ) : null}
    </Dialog>
  );
}

const hashOpponent = () => {
  if (typeof window === 'undefined') return null;
  const match = window.location.hash.match(/^#challenge-([\w-]+)$/);
  return match ? match[1] : null;
};

type RecordTab = 'history' | 'medals' | 'rules';

export function DuelsScreen() {
  const { token, medalProgress, progression } = useFrontier();
  const { live, result, myId, rivalOf, clearResult, outgoing } = useDuelHub();
  const { players } = useOnlinePlayers();
  const now = useNow(1000);
  const [tierId, setTierId] = useState<DuelTierId>('street');
  const [picked, setPicked] = useState<string | null>(hashOpponent);
  const [tab, setTab] = useState<RecordTab>('history');
  const [challenge, setChallenge] = useState<string | null>(hashOpponent);
  const [lobby, setLobby] = useState<DuelLobby | null>(null);

  const loadLobby = useCallback(() => {
    api
      .duels(token)
      .then(setLobby)
      .catch(() => undefined);
  }, [token]);

  // Reload after every result (history, cooldowns).
  useEffect(() => {
    loadLobby();
  }, [loadLobby, result]);

  const cooldowns = Object.fromEntries((lobby?.cooldowns ?? []).map((c) => [c.opponentId, Date.parse(c.until)]));
  const tier = tierById(tierId);
  const isFree = (id: string) => now === null || (cooldowns[id] ?? 0) <= now;
  const challengePlayer = challenge ? (players.find((p) => p.id === challenge) ?? null) : null;
  const opponent = players.find((p) => p.id === picked) ?? players.find((p) => isFree(p.id)) ?? players[0] ?? null;
  const activeCooldowns = now ? (lobby?.cooldowns ?? []).filter((c) => Date.parse(c.until) > now) : [];
  const history = lobby?.history ?? [];
  const tabs: TabDef<RecordTab>[] = [
    { id: 'history', label: 'Recent duels', count: history.length },
    { id: 'medals', label: 'Combat medals', count: MEDALS.filter((m) => medalProgress[m.id] >= m.goal).length },
    { id: 'rules', label: 'Duel rules' },
  ];
  const resultRival = result ? rivalOf(result) : null;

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

      <DuelArena>
        <FaceOff
          opponent={opponent}
          tierId={tierId}
          onTier={setTierId}
          onChallenge={() => opponent && setChallenge(opponent.id)}
          now={now}
          cooldowns={cooldowns}
        />
        <StreetLineup players={players} selectedId={opponent?.id ?? null} stake={tier.stake} onSelect={setPicked} now={now} cooldowns={cooldowns} />
      </DuelArena>

      <section aria-label="Your duel record" data-rise>
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Duel record" idBase="duels" />
        <div {...tabPanelProps('duels', tab)}>
          {tab === 'history' ? (
            <section data-lit className={f.panel} aria-label="Recent duels">
              <div className={f.row}>
                <span className={`${f.chip} ${f.chipGold}`}>Win streak: {progression?.duelWinStreak ?? 0}</span>
                <span className={f.chip}>
                  {activeCooldowns.length
                    ? `${activeCooldowns.length} rematch ${activeCooldowns.length === 1 ? 'cooldown' : 'cooldowns'} running`
                    : 'No rematch cooldowns'}
                </span>
                {outgoing ? <span className={f.chip}>Challenge waiting for {outgoing.opponent.username}</span> : null}
              </div>
              {history.length ? (
                <ul className={styles.history}>
                  {history.slice(0, 10).map((d) => {
                    const rival = toPlayer(rivalOf(d));
                    const won = d.winnerId === myId;
                    const cancelled = d.status === 'CANCELLED';
                    const mine = (myId && d.score[myId]) || 0;
                    return (
                      <li key={d.id} data-won={won}>
                        <span className={styles.historyMark}>{cancelled ? '–' : won ? 'W' : 'L'}</span>
                        <span className={styles.historyBody}>
                          <strong>{rival.username}</strong>
                          <span className={f.fine}>
                            {TIER_LABEL[d.tier]}
                            {d.kind !== 'NORMAL' ? ` · ${d.kind === 'REVENGE' ? 'Revenge' : 'Bounty'}` : ''}
                            {cancelled ? ' · called off' : ''}
                            {now && d.finishedAt ? ` · ${formatAgo(now - Date.parse(d.finishedAt))}` : ''}
                          </span>
                        </span>
                        <span className={f.number}>
                          {mine}–{d.score[rival.id] ?? 0}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={f.fine}>No duels yet.</p>
              )}
            </section>
          ) : null}
          {tab === 'medals' ? <MedalGrid /> : null}
          {tab === 'rules' ? <AntiRiggingRules /> : null}
        </div>
      </section>

      {challengePlayer && !live ? (
        <ChallengeDialog
          opponent={challengePlayer}
          tierId={tierId}
          onTier={setTierId}
          cooldownLeft={now ? Math.max(0, (cooldowns[challengePlayer.id] ?? 0) - now) : 0}
          onClose={() => {
            setChallenge(null);
            if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
          }}
        />
      ) : null}

      {live ? <QuickDraw /> : null}

      {result && resultRival ? (
        <DuelResult
          result={result}
          now={now}
          rematchAt={result.finishedAt ? Date.parse(result.finishedAt) + 90 * 60_000 : undefined}
          onRematch={() => {
            clearResult();
            setChallenge(resultRival.id);
          }}
          onClose={() => {
            clearResult();
            setChallenge(null);
          }}
        />
      ) : null}
    </div>
  );
}
