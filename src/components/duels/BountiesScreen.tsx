'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Avatar, EmptyState, FactionBadge, MedalGrid, PageHeader, PlayerName, frontierStyles as f } from '@/components/frontier/ui';
import { toPlayer } from '@/components/lounge/useLounge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon, LockIcon, RevolverIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { BOUNTY, cowardTax, duelMath, tierById } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration, msUntilEasternMidnight, useNow } from '@/lib/frontier/hooks';
import { formatCountdown, formatCredits } from '@/lib/format';
import type { BountyBoard, BountyCard, RevengeCard } from '@/lib/types';
import { useDuelHub } from './DuelHub';
import { BountyRules, CowardTaxRules } from './Rules';
import styles from './Duels.module.css';

type Kind = 'claim' | 'defend' | 'blocked';

const kindOf = (bounty: BountyCard): Kind => (bounty.mine ? 'defend' : bounty.sameFaction ? 'blocked' : 'claim');

function BountyDetails({ bounty, board, onClose }: { bounty: BountyCard; board: BountyBoard; onClose: () => void }) {
  const { token, characterBySlug, acBalance } = useFrontier();
  const { huntStarted, outgoing } = useDuelHub();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const target = toPlayer(bounty.target);
  const character = characterBySlug(target.characterSlug);
  const kind = kindOf(bounty);
  const saloon = tierById(BOUNTY.defaultTier);
  const math = duelMath(saloon.stake);
  const huntBlocked = kind === 'claim' && acBalance < board.hunterMinimum;
  const canHunt = kind === 'claim' && bounty.status === 'OPEN' && !board.actionUsed && !huntBlocked && target.online;
  const waiting = outgoing?.kind === 'BOUNTY' && outgoing.opponent.id === target.id;

  const hunt = async () => {
    setSending(true);
    try {
      const { duel } = await api.hunt(token, bounty.id);
      huntStarted(duel);
    } catch (err) {
      toast.show({ tone: 'error', title: 'The hunt did not start', message: (err as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      themed
      eyebrow={kind === 'defend' ? 'The bounty is on you' : kind === 'blocked' ? 'Same-faction target' : 'System bounty'}
      title={target.username}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {kind === 'claim' ? (
            <Button icon={<RevolverIcon size={16} />} loading={sending} disabled={!canHunt || waiting} onClick={() => void hunt()}>
              Start the hunt · {formatCredits(saloon.stake)} BC
            </Button>
          ) : null}
        </>
      }
    >
      <div className={styles.bountyDetail} data-faction={target.faction}>
        {character ? <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} /> : null}
        <div className={f.stackSm}>
          <FactionBadge faction={target.faction} />
          <p className={f.fine}>
            <span className={f.onlineDot} data-online={target.online} aria-hidden="true" /> {target.online ? 'At the saloon now' : 'Away: can only be hunted while online'}
          </p>
          {character ? <p className={f.muted}>{character.lore}</p> : null}
        </div>
      </div>

      <dl className={styles.potTable}>
        <div data-tone="gold">
          <dt>Bounty</dt>
          <dd>
            {formatCredits(bounty.ac)} BC + {bounty.renown} Renown
          </dd>
        </div>
        <div>
          <dt>Stake</dt>
          <dd>
            {saloon.name}: hunter {formatCredits(saloon.stake)} BC, target up to {formatCredits(saloon.stake)} BC
          </dd>
        </div>
        <div>
          <dt>Duel winner payout (full stakes)</dt>
          <dd>{formatCredits(math.payout)} BC</dd>
        </div>
        <div>
          <dt>Stand Your Ground bonus</dt>
          <dd>+{formatCredits(Math.round(bounty.ac * BOUNTY.standYourGroundBonus))} BC if the target wins</dd>
        </div>
      </dl>

      {kind === 'defend' ? (
        <p className={f.note}>A hunter from another faction can call you out today. Win and you keep the bounty plus 25%; lose and you get one revenge shot.</p>
      ) : null}
      {kind === 'blocked' ? <p className={f.warning}>Same-faction hunting is blocked. This one rides with your posse.</p> : null}
      {huntBlocked ? <p className={f.warning}>Hunters must hold {formatCredits(board.hunterMinimum)} BC. You have {formatCredits(acBalance)} BC.</p> : null}
      {board.actionUsed && bounty.status === 'OPEN' ? <p className={f.note}>You have used today&apos;s bounty action. The board resets at midnight Eastern Time.</p> : null}
      {bounty.status !== 'OPEN' ? <p className={f.note}>Settled today: {bounty.status === 'CLAIMED' ? 'claimed by a hunter' : 'defended by the target'}.</p> : null}
      {waiting ? (
        <p className={styles.inviteLine} role="status">
          <Spinner size={16} /> Call-out delivered. Waiting for {target.username} to draw…
        </p>
      ) : null}
    </Dialog>
  );
}

function RevengeDialog({ debt, onClose }: { debt: RevengeCard; onClose: () => void }) {
  const { callOut, outgoing } = useDuelHub();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const hunter = debt.hunter ? toPlayer(debt.hunter) : null;
  const fine = cowardTax(debt.bountyAc);
  const waiting = outgoing?.kind === 'REVENGE' && outgoing.opponent.id === hunter?.id;

  const send = async () => {
    setSending(true);
    try {
      await callOut(debt.id);
    } catch (err) {
      toast.show({ tone: 'error', title: 'Call-out not sent', message: (err as Error).message });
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
      eyebrow="Blood Debt · Instant Revenge"
      title={`Call out ${hunter?.username ?? 'the hunter'}`}
      footer={
        waiting ? null : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Not yet
            </Button>
            <Button icon={<RevolverIcon size={16} />} loading={sending} disabled={!hunter?.online} onClick={() => void send()}>
              Call Out for Revenge
            </Button>
          </>
        )
      }
    >
      <ul className={f.ruleList}>
        <li>
          <span>One-time revenge duel at the Saloon Table. Skips the 90-minute rematch cooldown.</span>
        </li>
        <li>
          <span>
            If {hunter?.username} declines, lets it ring out (60 s) or disconnects: a Coward Tax of <strong>{formatCredits(fine)} BC</strong> moves to you and
            they wear the Yellow-Belly for 24 hours.
          </span>
        </li>
      </ul>
      {!hunter?.online ? <p className={f.note}>{hunter?.username ?? 'The hunter'} is away. You can call them out when they are back at the saloon.</p> : null}
      {waiting ? (
        <p className={styles.inviteLine} role="status">
          <Spinner size={16} /> Call-out ringing. Waiting for {hunter?.username}…
        </p>
      ) : null}
    </Dialog>
  );
}

const REVENGE_STATUS: Record<RevengeCard['status'], string> = {
  OPEN: 'Open',
  WON: 'Collected',
  LOST: 'Lost',
  COWARD: 'Coward Tax',
  EXPIRED: 'Expired',
};

export function BountiesScreen() {
  const { token, me, characterBySlug, progression, paymentCatalog } = useFrontier();
  const { result } = useDuelHub();
  const toast = useToast();
  const now = useNow(1000);
  const [board, setBoard] = useState<BountyBoard | null>(null);
  const [details, setDetails] = useState<BountyCard | null>(null);
  const [revenge, setRevenge] = useState<RevengeCard | null>(null);
  const resetIn = now ? msUntilEasternMidnight(now) : null;

  const load = useCallback(() => {
    api
      .bounties(token)
      .then(setBoard)
      .catch(() => undefined);
  }, [token]);

  // Reload after every duel result and every 30 seconds (targets come and go online).
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load, result]);

  const statusOf = (bounty: BountyCard) => {
    if (bounty.status === 'CLAIMED') return { label: 'Claimed', tone: 'bad' };
    if (bounty.status === 'DEFENDED') return { label: 'Defended', tone: 'good' };
    const kind = kindOf(bounty);
    if (kind === 'blocked') return { label: 'Same faction · blocked', tone: 'muted' };
    if (kind === 'defend') return { label: 'Bounty on you', tone: 'gold' };
    if (board?.actionUsed) return { label: 'Daily action used', tone: 'muted' };
    return { label: bounty.target.online ? 'Open to claim' : 'Target away', tone: bounty.target.online ? 'gold' : 'muted' };
  };

  const debts = (board?.revenge ?? []).filter((r) => r.role === 'CHALLENGER');
  const owed = (board?.revenge ?? []).filter((r) => r.role === 'HUNTER' && r.status === 'OPEN');

  return (
    <div className={f.stack}>
      <PageHeader
        eyebrow="Module 2 · Daily System Bounties"
        title="The Bounty Board"
        description="Every day at midnight Eastern Time the county pins Bullet Chips and Renown on one outlaw from each faction. One claim or defense per outlaw, per day."
        actions={
          <Link href="/duels" className={styles.headerLink}>
            <RevolverIcon size={16} /> Duel Lobby
          </Link>
        }
      />

      <div className={styles.boardBar}>
        <span className={f.chip}>
          <ClockIcon size={12} /> New board in <strong className={f.mono}>{resetIn === null ? '--:--:--' : formatCountdown(resetIn)}</strong>
        </span>
        <span className={`${f.chip} ${board?.actionUsed ? '' : f.chipGold}`}>
          {board?.actionUsed ? 'Today’s bounty action used' : '1 bounty action available today'}
        </span>
        <span className={f.chip}>Headhunter progress: {Math.min(progression?.bountiesClaimed ?? 0, 3)}/3 claims</span>
      </div>

      {board && board.bounties.length ? (
        <ul className={styles.board} data-deal>
          {board.bounties.map((bounty) => {
            const target = toPlayer(bounty.target);
            const character = characterBySlug(target.characterSlug);
            const status = statusOf(bounty);
            const kind = kindOf(bounty);
            return (
              <li key={bounty.id}>
                <button type="button" data-tilt="11" className={styles.poster} data-faction={target.faction} data-kind={kind} onClick={() => setDetails(bounty)}>
                  <span data-glare aria-hidden="true" />
                  <span className={styles.nail} aria-hidden="true" />
                  <span className={styles.posterWanted}>{kind === 'defend' ? 'Bounty on you' : 'Wanted'}</span>
                  <span className={styles.posterFrame} data-pop>
                    {character ? <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} /> : null}
                    {kind === 'blocked' ? (
                      <span className={styles.posterLock}>
                        <LockIcon size={20} />
                      </span>
                    ) : null}
                  </span>
                  <span className={styles.posterName}>{target.username}</span>
                  <FactionBadge faction={target.faction} />
                  <span className={styles.posterReward} data-pop="high">
                    <strong>{formatCredits(bounty.ac)} BC</strong>
                    <span>+{bounty.renown} Renown</span>
                  </span>
                  <span className={styles.posterMeta}>
                    <span>Stake: Saloon Table</span>
                    <span className={f.mono}>{resetIn === null ? '' : formatShortDuration(resetIn)} left</span>
                  </span>
                  <span className={styles.posterStatus} data-tone={status.tone}>
                    {status.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          title={board ? 'No bounties posted yet' : 'Reading the board…'}
          message={board ? 'The county pins new bounties at midnight Eastern Time.' : undefined}
          action={
            board && paymentCatalog?.demoTools ? (
              <Button
                variant="secondary"
                onClick={() =>
                  void api
                    .demoRunJob(token, 'bounties')
                    .then(load)
                    .catch((err: Error) => toast.show({ tone: 'error', title: 'Could not post bounties', message: err.message }))
                }
              >
                Post today&apos;s bounties (demo)
              </Button>
            ) : undefined
          }
        />
      )}

      <section className={f.stack} data-rise aria-labelledby="debts-title">
        <h2 id="debts-title" className={f.panelTitle}>
          Blood Debts
        </h2>
        {debts.length ? (
          <ul className={styles.debts}>
            {debts.map((debt) => {
              const hunter = debt.hunter ? toPlayer(debt.hunter) : null;
              const expiresAt = Date.parse(debt.expiresAt);
              const status = debt.status === 'OPEN' && now !== null && expiresAt <= now ? 'EXPIRED' : debt.status;
              return (
                <li key={debt.id} className={styles.debt} data-status={status.toLowerCase()}>
                  <div className={styles.debtPair}>
                    {hunter ? <Avatar slug={hunter.characterSlug} faction={hunter.faction} name={hunter.username} size={48} /> : null}
                    <span className={styles.debtVs}>vs</span>
                    <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={48} />
                  </div>
                  <dl className={styles.debtFacts}>
                    <div>
                      <dt>Hunter</dt>
                      <dd>{hunter ? <PlayerName name={hunter.username} yellowBellyUntil={hunter.yellowBellyUntil} now={now} /> : 'Unknown'}</dd>
                    </div>
                    <div>
                      <dt>Original bounty</dt>
                      <dd>{formatCredits(debt.bountyAc)} BC</dd>
                    </div>
                    <div>
                      <dt>Revenge status</dt>
                      <dd>{status === 'COWARD' ? `Coward Tax +${formatCredits(debt.fine ?? 0)} BC` : REVENGE_STATUS[status]}</dd>
                    </div>
                    <div>
                      <dt>Time left</dt>
                      <dd className={f.mono}>{status === 'OPEN' && now !== null ? formatShortDuration(expiresAt - now) : '—'}</dd>
                    </div>
                  </dl>
                  <Button icon={<RevolverIcon size={16} />} disabled={status !== 'OPEN'} onClick={() => setRevenge(debt)}>
                    Call Out for Revenge
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={f.fine}>No Blood Debts. Lose a bounty defense and you will get one shot at revenge.</p>
        )}
        {owed.length ? (
          <p className={f.warning}>
            You owe {owed.length === 1 ? 'a Blood Debt' : `${owed.length} Blood Debts`}. If a call-out comes, answer it: ducking costs the Coward Tax and a Yellow-Belly
            mark.
          </p>
        ) : null}
      </section>

      <div className={f.grid2} data-rise>
        <BountyRules />
        <CowardTaxRules />
      </div>

      <section className={f.stack} aria-labelledby="bounty-medals">
        <h2 id="bounty-medals" className={f.panelTitle}>
          Combat medals
        </h2>
        <MedalGrid />
      </section>

      {details && board ? <BountyDetails bounty={details} board={board} onClose={() => setDetails(null)} /> : null}
      {revenge ? <RevengeDialog debt={revenge} onClose={() => setRevenge(null)} /> : null}
    </div>
  );
}
