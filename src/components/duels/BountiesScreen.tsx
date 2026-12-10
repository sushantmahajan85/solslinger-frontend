'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar, FactionBadge, MedalGrid, PageHeader, PlayerName, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ClockIcon, LockIcon, RevolverIcon, ShieldIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { BOUNTY, FACTION_SHORT, cowardTax, duelMath, tierById } from '@/lib/frontier/config';
import { useFrontier, type BloodDebt } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration, msUntilEasternMidnight, randomBetween, useNow } from '@/lib/frontier/hooks';
import { BOUNTY_POOL, PLAYERS, playerById, type MockPlayer } from '@/lib/frontier/mock';
import { formatCountdown, formatCredits } from '@/lib/format';
import type { FactionTheme } from '@/lib/types';
import { DuelResult, type ResultExtra } from './DuelResult';
import { QuickDraw, type SeriesResult } from './QuickDraw';
import { BountyRules, CowardTaxRules } from './Rules';
import styles from './Duels.module.css';

type BountyKind = 'claim' | 'defend' | 'blocked';

interface Bounty {
  kind: BountyKind;
  characterSlug: string;
  faction: FactionTheme;
  ac: number;
  renown: number;
  /** The outlaw riding this avatar (claim) or the hunter coming for you (defend). */
  rivalId: string;
}

const seedOf = (text: string) => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);

/** Today's board: your own avatar to defend, one rival to hunt, one same-faction target you may not touch. */
function buildBoard(day: string, myFaction: FactionTheme, mySlug: string): Bounty[] {
  const seed = seedOf(day);
  const enemies = BOUNTY_POOL.filter((b) => b.faction !== myFaction);
  const allies = BOUNTY_POOL.filter((b) => b.faction === myFaction && b.characterSlug !== mySlug);
  const hunters = PLAYERS.filter((p) => p.faction !== myFaction && p.online);
  const target = enemies[seed % enemies.length];
  const board: Bounty[] = [
    { kind: 'claim', characterSlug: target.characterSlug, faction: target.faction, ac: target.ac, renown: target.renown, rivalId: target.wornBy },
  ];
  if (allies.length) {
    const ally = allies[seed % allies.length];
    board.push({ kind: 'blocked', characterSlug: ally.characterSlug, faction: ally.faction, ac: ally.ac, renown: ally.renown, rivalId: ally.wornBy });
  }
  if (mySlug) {
    board.unshift({ kind: 'defend', characterSlug: mySlug, faction: myFaction, ac: 2_000 + (seed % 5) * 200, renown: 150, rivalId: hunters[seed % hunters.length].id });
  }
  return board.slice(0, BOUNTY.targetsPerDay);
}

interface Hunt {
  bounty: Bounty;
  opponent: MockPlayer;
  stake: number;
  kind: 'bounty-claim' | 'bounty-defense' | 'revenge';
  debtId?: string;
}

function BountyDetails({ bounty, onClose, onStart }: { bounty: Bounty; onClose: () => void; onStart: (stake: number) => void }) {
  const { characterBySlug, acBalance, bountyActionUsed, state } = useFrontier();
  const character = characterBySlug(bounty.characterSlug);
  const rival = playerById(bounty.rivalId);
  const saloon = tierById(BOUNTY.defaultTier);
  const minimum = Math.min(saloon.stake, acBalance);
  const [stake, setStake] = useState(minimum);
  const outcome = state.bountyOutcomes[bounty.characterSlug];
  const huntBlocked = bounty.kind === 'claim' && acBalance < BOUNTY.hunterMinimum;
  const canAct = !bountyActionUsed && !outcome && bounty.kind !== 'blocked' && !huntBlocked && acBalance > 0;
  const math = duelMath(bounty.kind === 'defend' ? stake : saloon.stake);

  return (
    <Dialog
      open
      onClose={onClose}
      themed
      eyebrow={bounty.kind === 'defend' ? 'A hunter is coming for you' : bounty.kind === 'blocked' ? 'Same-faction target' : 'System bounty'}
      title={character?.name ?? 'Wanted'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {bounty.kind === 'claim' ? (
            <Button icon={<RevolverIcon size={16} />} disabled={!canAct} onClick={() => onStart(saloon.stake)}>
              Start the hunt · {formatCredits(saloon.stake)} BC
            </Button>
          ) : bounty.kind === 'defend' ? (
            <Button icon={<ShieldIcon size={16} />} disabled={!canAct} onClick={() => onStart(stake)}>
              Stand your ground · {formatCredits(stake)} BC
            </Button>
          ) : null}
        </>
      }
    >
      <div className={styles.bountyDetail} data-faction={bounty.faction}>
        {character ? <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} /> : null}
        <div className={f.stackSm}>
          <FactionBadge faction={bounty.faction} />
          {character ? <p className={f.muted}>{character.lore}</p> : null}
          {rival ? (
            <p className={f.fine}>
              {bounty.kind === 'defend' ? `Hunter: ${rival.username} (${FACTION_SHORT[rival.faction]})` : `Riding this avatar today: ${rival.username}`}
            </p>
          ) : null}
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
          <dd>{bounty.kind === 'defend' ? `${formatCredits(stake)} BC (your choice)` : `${saloon.name} · ${formatCredits(saloon.stake)} BC`}</dd>
        </div>
        <div>
          <dt>Duel winner payout</dt>
          <dd>{formatCredits(math.payout)} BC</dd>
        </div>
        {bounty.kind === 'defend' ? (
          <div>
            <dt>Stand Your Ground bonus</dt>
            <dd>+{formatCredits(Math.round(bounty.ac * BOUNTY.standYourGroundBonus))} BC</dd>
          </div>
        ) : null}
      </dl>

      {bounty.kind === 'defend' && canAct ? (
        <label className={f.field}>
          <span className={f.fieldLabel}>Your stake: {formatCredits(stake)} BC (up to your {formatCredits(acBalance)} BC balance)</span>
          <input
            type="range"
            className={styles.range}
            min={Math.max(1, Math.min(250, acBalance))}
            max={Math.max(1, acBalance)}
            step={50}
            value={stake}
            onChange={(event) => setStake(Number(event.target.value))}
          />
        </label>
      ) : null}

      {bounty.kind === 'blocked' ? <p className={f.warning}>Same-faction hunting is blocked. This one rides with your posse.</p> : null}
      {huntBlocked ? <p className={f.warning}>Hunters must hold {formatCredits(BOUNTY.hunterMinimum)} BC. You have {formatCredits(acBalance)} BC.</p> : null}
      {bountyActionUsed && !outcome ? <p className={f.note}>You have used today&apos;s bounty action. The board resets at midnight Eastern Time.</p> : null}
      {outcome ? <p className={f.note}>Settled today: {outcome === 'claimed' ? 'claimed' : outcome === 'defended' ? 'defended' : outcome === 'lost' ? 'lost the defense' : 'hunt failed'}.</p> : null}
    </Dialog>
  );
}

function RevengeDialog({ debt, onClose, onAccepted }: { debt: BloodDebt; onClose: () => void; onAccepted: () => void }) {
  const { updateBloodDebt, adjustAc, markYellowBelly } = useFrontier();
  const toast = useToast();
  const hunter = playerById(debt.hunterId);
  const [stage, setStage] = useState<'review' | 'sent' | 'accepted' | 'coward'>('review');
  const timer = useRef<number | null>(null);
  const fine = cowardTax(debt.bounty);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const callOut = () => {
    setStage('sent');
    const roll = Math.random();
    timer.current = window.setTimeout(() => {
      if (roll < 0.6) {
        setStage('accepted');
        timer.current = window.setTimeout(onAccepted, 900);
      } else {
        // Declined, let it expire or dropped the connection: the Coward Tax applies.
        adjustAc(fine);
        markYellowBelly(debt.hunterId);
        updateBloodDebt(debt.id, { status: 'coward', fine });
        setStage('coward');
        toast.show({ tone: 'success', eyebrow: 'Coward Tax', title: `${hunter?.username} ducked the call-out`, message: `+${formatCredits(fine)} BC moved to you. Yellow-Belly for 24h.` });
      }
    }, randomBetween([1_600, 3_000]));
  };

  return (
    <Dialog
      open
      onClose={onClose}
      locked={stage === 'sent' || stage === 'accepted'}
      themed
      eyebrow="Blood Debt · Instant Revenge"
      title={`Call out ${hunter?.username ?? 'the hunter'}`}
      footer={
        stage === 'review' ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Not yet
            </Button>
            <Button icon={<RevolverIcon size={16} />} onClick={callOut}>
              Call Out for Revenge
            </Button>
          </>
        ) : stage === 'coward' ? (
          <Button onClick={onClose}>Close the debt</Button>
        ) : null
      }
    >
      <ul className={f.ruleList}>
        <li>
          <span>One-time revenge duel at the Saloon Table. Skips the 90-minute rematch cooldown.</span>
        </li>
        <li>
          <span>
            If {hunter?.username} declines, lets it expire or disconnects: Coward Tax of <strong>{formatCredits(fine)} BC</strong> moves to you and they wear the
            Yellow-Belly for 24 hours.
          </span>
        </li>
      </ul>
      {stage === 'sent' ? (
        <p className={styles.inviteLine} role="status">
          <Spinner size={16} /> Call-out delivered. Waiting for {hunter?.username}…
        </p>
      ) : null}
      {stage === 'accepted' ? (
        <p className={styles.inviteLine} data-tone="good" role="status">
          {hunter?.username} answered the call. Draw.
        </p>
      ) : null}
      {stage === 'coward' ? (
        <p className={styles.inviteLine} data-tone="good" role="status">
          {hunter?.username} would not face you. Coward Tax collected: +{formatCredits(fine)} BC. Blood Debt closed.
        </p>
      ) : null}
    </Dialog>
  );
}

export function BountiesScreen() {
  const { me, state, characterBySlug, recordDuel, startCooldown, recordBounty, adjustAc, addBloodDebt, updateBloodDebt, bountyActionUsed } = useFrontier();
  const toast = useToast();
  const now = useNow(1000);
  const board = buildBoard(state.day, me.faction, me.characterSlug);
  const [details, setDetails] = useState<Bounty | null>(null);
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [revenge, setRevenge] = useState<BloodDebt | null>(null);
  const [result, setResult] = useState<{ hunt: Hunt; series: SeriesResult; title: string; extras: ResultExtra[]; note?: string } | null>(null);
  const resetIn = now ? msUntilEasternMidnight(now) : null;

  const statusOf = (bounty: Bounty) => {
    const outcome = state.bountyOutcomes[bounty.characterSlug];
    if (outcome) return { label: { claimed: 'Claimed', missed: 'Hunt failed', defended: 'Defended', lost: 'Taken' }[outcome], tone: outcome === 'claimed' || outcome === 'defended' ? 'good' : 'bad' };
    if (bounty.kind === 'blocked') return { label: 'Same faction · blocked', tone: 'muted' };
    if (bountyActionUsed) return { label: 'Daily action used', tone: 'muted' };
    return bounty.kind === 'defend' ? { label: 'Defend', tone: 'gold' } : { label: 'Open to claim', tone: 'gold' };
  };

  const finishHunt = (series: SeriesResult) => {
    if (!hunt) return;
    const { bounty, opponent, stake, kind } = hunt;
    const { payout } = duelMath(stake);
    recordDuel({ opponentId: opponent.id, tier: 'saloon', won: series.won, score: `${series.score[0]}–${series.score[1]}`, kind }, stake, payout);
    const extras: ResultExtra[] = [];
    let title = series.won ? 'Victory at high noon' : 'You ate the dust';
    let note: string | undefined;

    if (kind === 'bounty-claim') {
      startCooldown(opponent.id);
      recordBounty(bounty.characterSlug, series.won ? 'claimed' : 'missed');
      if (series.won) {
        adjustAc(bounty.ac);
        extras.push({ label: 'Bounty claimed', value: `+${formatCredits(bounty.ac)} BC · +${bounty.renown} Renown`, tone: 'gold' });
        title = 'Bounty claimed';
      } else note = 'The bounty stays on the board for someone else. Your daily bounty action is spent.';
    } else if (kind === 'bounty-defense') {
      startCooldown(opponent.id);
      recordBounty(bounty.characterSlug, series.won ? 'defended' : 'lost');
      if (series.won) {
        const bonus = Math.round(bounty.ac * BOUNTY.standYourGroundBonus);
        adjustAc(bounty.ac + bonus);
        extras.push({ label: 'Bounty kept', value: `+${formatCredits(bounty.ac)} BC`, tone: 'gold' });
        extras.push({ label: `Stand Your Ground (+${BOUNTY.standYourGroundBonus * 100}%)`, value: `+${formatCredits(bonus)} BC`, tone: 'gold' });
        title = 'Stand Your Ground';
        note = 'Untouchable: a defense won is a medal earned.';
      } else {
        addBloodDebt(opponent.id, bounty.ac);
        note = `${opponent.username} took the bounty. A Blood Debt is open: call them out for revenge within 24 hours, no cooldown.`;
      }
    } else if (hunt.debtId) {
      updateBloodDebt(hunt.debtId, { status: series.won ? 'won' : 'lost' });
      title = series.won ? 'Blood Debt Collected' : 'The debt stands unpaid';
      note = series.won ? 'Revenge served. The Blood Debt Collected medal is yours.' : 'Your one revenge shot is spent. The Blood Debt is closed.';
    }
    setHunt(null);
    setResult({ hunt, series, title, extras, note });
  };

  return (
    <div className={f.stack}>
      <PageHeader
        eyebrow="Module 2 · Daily System Bounties"
        title="The Bounty Board"
        description="Every 24 hours the county pins Bullet Chips and Renown on a few fixed faces. One claim or defense per outlaw, per day."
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
        <span className={`${f.chip} ${bountyActionUsed ? '' : f.chipGold}`}>
          {bountyActionUsed ? 'Today’s bounty action used' : '1 bounty action available today'}
        </span>
        <span className={f.chip}>Headhunter progress: {Math.min(state.bountiesClaimed, 3)}/3 claims</span>
      </div>

      <ul className={styles.board} data-deal>
        {board.map((bounty) => {
          const character = characterBySlug(bounty.characterSlug);
          const status = statusOf(bounty);
          return (
            <li key={bounty.characterSlug}>
              <button type="button" data-tilt="11" className={styles.poster} data-faction={bounty.faction} data-kind={bounty.kind} onClick={() => setDetails(bounty)}>
                <span data-glare aria-hidden="true" />
                <span className={styles.nail} aria-hidden="true" />
                <span className={styles.posterWanted}>{bounty.kind === 'defend' ? 'Bounty on you' : 'Wanted'}</span>
                <span className={styles.posterFrame} data-pop>
                  {character ? <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} /> : null}
                  {bounty.kind === 'blocked' ? (
                    <span className={styles.posterLock}>
                      <LockIcon size={20} />
                    </span>
                  ) : null}
                </span>
                <span className={styles.posterName}>{character?.name ?? bounty.characterSlug}</span>
                <FactionBadge faction={bounty.faction} />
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

      <section className={f.stack} data-rise aria-labelledby="debts-title">
        <h2 id="debts-title" className={f.panelTitle}>
          Blood Debts
        </h2>
        {state.bloodDebts.length ? (
          <ul className={styles.debts}>
            {state.bloodDebts.map((debt) => {
              const hunter = playerById(debt.hunterId);
              const expired = debt.status === 'open' && now !== null && debt.expiresAt <= now;
              const status = expired ? 'expired' : debt.status;
              return (
                <li key={debt.id} className={styles.debt} data-status={status}>
                  <div className={styles.debtPair}>
                    {hunter ? <Avatar slug={hunter.characterSlug} faction={hunter.faction} name={hunter.username} size={48} /> : null}
                    <span className={styles.debtVs}>vs</span>
                    <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={48} />
                  </div>
                  <dl className={styles.debtFacts}>
                    <div>
                      <dt>Hunter</dt>
                      <dd>{hunter ? <PlayerName name={hunter.username} yellowBellyUntil={state.yellowBelly[hunter.id]} now={now} /> : 'Unknown'}</dd>
                    </div>
                    <div>
                      <dt>Challenger</dt>
                      <dd>{me.username} (you)</dd>
                    </div>
                    <div>
                      <dt>Original bounty</dt>
                      <dd>{formatCredits(debt.bounty)} BC</dd>
                    </div>
                    <div>
                      <dt>Revenge status</dt>
                      <dd>
                        {
                          {
                            open: 'Open',
                            won: 'Collected',
                            lost: 'Lost',
                            coward: `Coward Tax +${formatCredits(debt.fine ?? 0)} BC`,
                            expired: 'Expired',
                          }[status]
                        }
                      </dd>
                    </div>
                    <div>
                      <dt>Time left</dt>
                      <dd className={f.mono}>{status === 'open' && now !== null ? formatShortDuration(debt.expiresAt - now) : '—'}</dd>
                    </div>
                  </dl>
                  <Button icon={<RevolverIcon size={16} />} disabled={status !== 'open'} onClick={() => setRevenge(debt)}>
                    Call Out for Revenge
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={f.fine}>No Blood Debts. Lose a bounty defense and you will get one shot at revenge.</p>
        )}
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

      {details ? (
        <BountyDetails
          bounty={details}
          onClose={() => setDetails(null)}
          onStart={(stake) => {
            const opponent = playerById(details.rivalId);
            if (!opponent) return;
            setHunt({ bounty: details, opponent, stake, kind: details.kind === 'defend' ? 'bounty-defense' : 'bounty-claim' });
            setDetails(null);
          }}
        />
      ) : null}

      {revenge ? (
        <RevengeDialog
          debt={revenge}
          onClose={() => setRevenge(null)}
          onAccepted={() => {
            const opponent = playerById(revenge.hunterId);
            if (opponent) {
              setHunt({
                bounty: { kind: 'claim', characterSlug: opponent.characterSlug, faction: opponent.faction, ac: revenge.bounty, renown: 0, rivalId: opponent.id },
                opponent,
                stake: tierById('saloon').stake,
                kind: 'revenge',
                debtId: revenge.id,
              });
            } else toast.show({ tone: 'error', title: 'The hunter left the Territories' });
            setRevenge(null);
          }}
        />
      ) : null}

      {hunt ? <QuickDraw opponent={hunt.opponent} stake={hunt.stake} tierName={hunt.kind === 'revenge' ? 'Instant Revenge' : 'Bounty · Saloon Table'} onFinish={finishHunt} /> : null}

      {result ? (
        <DuelResult
          result={result.series}
          opponent={result.hunt.opponent}
          stake={result.hunt.stake}
          tierName={result.hunt.kind === 'revenge' ? 'Instant Revenge' : result.hunt.kind === 'bounty-defense' ? 'Bounty defense' : 'Bounty hunt'}
          title={result.title}
          extras={result.extras}
          note={result.note ? <p className={f.note}>{result.note}</p> : undefined}
          now={now}
          onClose={() => setResult(null)}
        />
      ) : null}
    </div>
  );
}
