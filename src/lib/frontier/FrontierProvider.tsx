'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Checkout, type PayAction } from '@/components/payment/Checkout';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useRealtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import { DuelHub } from '@/components/duels/DuelHub';
import type { Socket } from 'socket.io-client';
import { useSandbox } from '@/lib/sandbox';
import {
  type Character,
  type FactionTheme,
  type PaidActionId,
  type Payment,
  type PaymentCatalog,
  type Profile,
  type Progression,
  type Rank,
  type WalletSummary,
} from '@/lib/types';
import { BOUNTY, LOUNGE, MEDALS, PAID_ACTION_FALLBACK, REMATCH_COOLDOWN_MS, SANDBOX_EFFECTS, TIME, type DuelTierId, type MedalId } from './config';
import { higherRank, pathProgress, readJson, useCharacterCatalog, easternDayKey, writeJson, type CharacterCatalog } from './hooks';
import { DUEL_HISTORY, PLAYERS, SEEDED_BLOOD_DEBT, type MockPlayer } from './mock';

/* ---------------------------------------------------------------- Persisted prototype state */

export interface DuelRecord {
  id: string;
  opponentId: string;
  tier: DuelTierId;
  won: boolean;
  score: string;
  at: number;
  kind: 'duel' | 'bounty-claim' | 'bounty-defense' | 'revenge';
}

export interface BloodDebt {
  id: string;
  hunterId: string;
  bounty: number;
  expiresAt: number;
  status: 'open' | 'won' | 'lost' | 'coward' | 'expired';
  fine?: number;
}

interface PrototypeState {
  day: string;
  blocked: string[];
  peeksUsed: number;
  renownMessages: number;
  acDelta: number;
  acEarned: number;
  streak: number;
  seriesWins: number;
  standYourGround: number;
  revengeWins: number;
  bountiesClaimed: number;
  bountyActionDay: string | null;
  bountyOutcomes: Record<string, 'claimed' | 'missed' | 'defended' | 'lost'>;
  cooldowns: Record<string, number>;
  yellowBelly: Record<string, number>;
  bloodDebts: BloodDebt[];
  duels: DuelRecord[];
  /** Unused since Module 3 (the server records pardons); kept so older saved state still loads. */
  pardon: { from: FactionTheme; to: FactionTheme; characterSlug: string; at: number } | null;
}

const freshState = (now: number): PrototypeState => ({
  day: easternDayKey(now),
  blocked: [],
  peeksUsed: 0,
  renownMessages: 0,
  acDelta: 0,
  acEarned: 0,
  streak: 1,
  seriesWins: 2,
  standYourGround: 0,
  revengeWins: 0,
  bountiesClaimed: 1,
  bountyActionDay: null,
  bountyOutcomes: {},
  cooldowns: {},
  yellowBelly: {},
  bloodDebts: [
    {
      id: 'bd-seeded',
      hunterId: SEEDED_BLOOD_DEBT.hunterId,
      bounty: SEEDED_BLOOD_DEBT.bounty,
      expiresAt: now + SEEDED_BLOOD_DEBT.hoursLeft * TIME.HOUR,
      status: 'open',
    },
  ],
  duels: DUEL_HISTORY.map((d) => ({ ...d, at: now - d.minutesAgo * TIME.MINUTE, kind: 'duel' as const })),
  pardon: null,
});

/** Daily counters reset at midnight Eastern Time; everything else carries over. */
function loadState(wallet: string): PrototypeState {
  const now = Date.now();
  const stored = readJson<PrototypeState | null>(`solslinger.frontier.${wallet}`, null);
  if (!stored) return freshState(now);
  const today = easternDayKey(now);
  return stored.day === today
    ? { ...freshState(now), ...stored }
    : { ...freshState(now), ...stored, day: today, peeksUsed: 0, renownMessages: 0, bountyOutcomes: {} };
}

/* ---------------------------------------------------------------- Context */

export interface Me {
  id: 'me';
  username: string;
  walletAddress: string;
  faction: FactionTheme;
  characterSlug: string;
  character: Character | null;
  rank: Rank;
  verified: boolean;
}

interface PayOptions {
  /** One line on what the player gets, under the item name in the checkout. */
  description?: React.ReactNode;
  /** Shown under the item in the checkout. */
  context?: React.ReactNode;
  /** What the purchase is for, checked by the API (pardon target, drink recipient, pin message). */
  params?: Record<string, string>;
  onSettled?: (payment: Payment) => void;
}

interface FrontierValue {
  profile: Profile;
  token: string;
  me: Me;
  characters: CharacterCatalog | null;
  characterBySlug: (slug: string) => Character | null;
  summary: WalletSummary | null;
  paymentCatalog: PaymentCatalog | null;
  payments: Payment[];
  /** Module 3 state from the server: rank, Posse Pass, renown and pardon status. */
  progression: Progression | null;
  /** The live connection (Socket.io), shared by every Frontier screen. */
  socket: Socket | null;
  connected: boolean;
  refreshProgression: () => Promise<void>;
  /** USD value of the $SLNGR held, or null when it cannot be read (no token configured, RPC down). */
  slingerUsd: number | null;
  slingerHeld: string | null;
  refreshBank: () => Promise<void>;
  acBalance: number;
  lifetimeAc: number;
  posseOwned: boolean;
  priceOf: (id: PaidActionId) => { label: string; usdCents: number; amount: string | null };
  pay: (id: PaidActionId, options?: PayOptions) => void;

  state: PrototypeState;
  players: MockPlayer[];
  isBlocked: (id: string) => boolean;
  block: (id: string) => void;
  unblock: (id: string) => void;
  peekLimit: number;
  peeksLeft: number;
  takePeek: () => boolean;
  /** Returns true while the message still earns renown today. */
  recordMessage: () => boolean;
  recordDuel: (record: Omit<DuelRecord, 'id' | 'at'>, stake: number, payout: number) => void;
  adjustAc: (amount: number) => void;
  startCooldown: (opponentId: string) => void;
  bountyActionUsed: boolean;
  recordBounty: (characterSlug: string, outcome: PrototypeState['bountyOutcomes'][string]) => void;
  addBloodDebt: (hunterId: string, bounty: number) => void;
  updateBloodDebt: (id: string, patch: Partial<BloodDebt>) => void;
  markYellowBelly: (playerId: string) => void;
  medalProgress: Record<MedalId, number>;
}

const FrontierContext = createContext<FrontierValue | null>(null);

/** Mounted once the player is signed in, inside the Frontier layout (keyed by wallet). */
export function FrontierProvider({ profile, token, children }: { profile: Profile; token: string; children: React.ReactNode }) {
  const toast = useToast();
  const { setProfile } = useSession();
  const { socket, connected } = useRealtime(token);
  const { catalog: characters } = useCharacterCatalog();
  const [state, setState] = useState<PrototypeState>(() => loadState(profile.walletAddress));
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [paymentCatalog, setPaymentCatalog] = useState<PaymentCatalog | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [progression, setProgression] = useState<Progression | null>(null);
  // Sandbox: payments are simulated (the switch is on the lobby's bottom bar). Only SANDBOX_EFFECTS take effect.
  const [sandbox] = useSandbox();
  const [paying, setPaying] = useState<({ action: PayAction } & PayOptions) | null>(null);

  useEffect(() => writeJson(`solslinger.frontier.${profile.walletAddress}`, state), [state, profile.walletAddress]);

  const refreshProgression = useCallback(async () => {
    try {
      setProgression(await api.progression(token));
    } catch {
      // Keeps the last known values; the next refresh tries again.
    }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    api
      .progression(token)
      .then((next) => {
        if (!cancelled) setProgression(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  const refreshBank = useCallback(async () => {
    const [nextSummary, nextCatalog, nextPayments] = await Promise.allSettled([
      api.wallet(token),
      api.paymentCatalog(token),
      api.payments(token),
    ]);
    if (nextSummary.status === 'fulfilled') setSummary(nextSummary.value);
    if (nextCatalog.status === 'fulfilled') setPaymentCatalog(nextCatalog.value);
    if (nextPayments.status === 'fulfilled') setPayments(nextPayments.value.payments);
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.wallet(token), api.paymentCatalog(token), api.payments(token)]).then(([s, c, p]) => {
      if (cancelled) return;
      if (s.status === 'fulfilled') setSummary(s.value);
      if (c.status === 'fulfilled') setPaymentCatalog(c.value);
      if (p.status === 'fulfilled') setPayments(p.value.payments);
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  // The server reads the real $SLNGR balance and values it at the sandbox price.
  const slingerHeld = progression?.paths.slingerUsd.held ?? null;
  const slingerUsd = progression?.paths.slingerUsd.value ?? null;
  const posseOwned =
    progression?.pass.owned ??
    profile.pass?.owned ??
    payments.some((payment) => payment.action === 'POSSE_PASS' && payment.status === 'SETTLED');

  const characterBySlug = useCallback((slug: string) => characters?.bySlug.get(slug) ?? null, [characters]);

  const lifetimeAc = (progression?.paths.lifetimeAc.value ?? summary?.wallet.lifetimeEarned ?? 0) + state.acEarned;
  const me = useMemo<Me>(() => {
    const faction = profile.faction?.themeKey ?? 'outlaws';
    const characterSlug = profile.character?.slug ?? '';
    // The server's rank never drops; until it loads, work it out from the same thresholds.
    const rank =
      progression?.rank ?? higherRank(pathProgress('credits', lifetimeAc).rank, pathProgress('wallet', slingerUsd ?? 0).rank);
    return {
      id: 'me',
      username: profile.username ?? 'Unnamed drifter',
      walletAddress: profile.walletAddress,
      faction,
      characterSlug,
      character: characters?.bySlug.get(characterSlug) ?? profile.character,
      rank,
      verified: posseOwned,
    };
  }, [profile, progression, lifetimeAc, slingerUsd, characters, posseOwned]);

  const priceOf = useCallback(
    (id: PaidActionId) => {
      const live = paymentCatalog?.actions.find((a) => a.id === id);
      return live
        ? { label: live.label, usdCents: live.usdCents, amount: `${live.amount} ${paymentCatalog?.token.symbol ?? ''}`.trim() }
        : { ...PAID_ACTION_FALLBACK[id], amount: null };
    },
    [paymentCatalog],
  );

  const pay = useCallback(
    (id: PaidActionId, options: PayOptions = {}) => {
      if (!paymentCatalog) {
        toast.show({ tone: 'info', title: 'The Bank is still opening', message: 'Try again in a moment.' });
        return;
      }
      if (!paymentCatalog.mode) {
        toast.show({ tone: 'error', title: 'The counter is closed', message: 'Paid actions are not switched on yet.' });
        return;
      }
      if (sandbox && !paymentCatalog.sandbox) {
        toast.show({ tone: 'error', title: 'Sandbox unavailable', message: 'Simulated payments are not available on this server.' });
        return;
      }
      // On real money, only the Posse Pass unlocks anything yet; the other actions arrive with later modules.
      if (!sandbox && paymentCatalog.mode === 'mainnet' && id !== 'POSSE_PASS' && id !== 'SYNDICATE_PARDON') {
        toast.show({
          tone: 'info',
          title: `${PAID_ACTION_FALLBACK[id].label} is coming soon`,
          message: 'Only the Posse Pass and the Syndicate Pardon can be bought with $SLNGR for now.',
        });
        return;
      }
      if (id === 'POSSE_PASS' && posseOwned) {
        toast.show({ tone: 'success', title: 'You already hold the Posse Pass', message: 'It is yours for good.' });
        return;
      }
      const action = paymentCatalog.actions.find((a) => a.id === id);
      if (!action) {
        toast.show({ tone: 'error', title: 'Not for sale yet', message: `${PAID_ACTION_FALLBACK[id].label} is not in the catalog.` });
        return;
      }
      setPaying({ action, ...options });
    },
    [paymentCatalog, toast, posseOwned, sandbox],
  );

  /* ---- prototype actions ---- */
  const update = useCallback((patch: (s: PrototypeState) => Partial<PrototypeState>) => {
    setState((current) => ({ ...current, ...patch(current) }));
  }, []);

  const peekLimit = posseOwned ? LOUNGE.peeksPerDay.posse : LOUNGE.peeksPerDay.free;
  const peeksLeft = Math.max(0, peekLimit - state.peeksUsed);

  const value = useMemo<FrontierValue>(() => {
    const blocked = new Set(state.blocked);
    return {
      profile,
      token,
      me,
      characters,
      characterBySlug,
      summary,
      paymentCatalog,
      payments,
      progression,
      refreshProgression,
      socket,
      connected,
      slingerUsd,
      slingerHeld,
      refreshBank,
      acBalance: (summary?.wallet.balance ?? 0) + state.acDelta,
      lifetimeAc,
      posseOwned,
      priceOf,
      pay,
      state,
      players: PLAYERS.filter((player) => !blocked.has(player.id)),
      isBlocked: (id) => blocked.has(id),
      block: (id) => update((s) => ({ blocked: s.blocked.includes(id) ? s.blocked : [...s.blocked, id] })),
      unblock: (id) => update((s) => ({ blocked: s.blocked.filter((b) => b !== id) })),
      peekLimit,
      peeksLeft,
      takePeek: () => {
        if (peeksLeft <= 0) return false;
        update((s) => ({ peeksUsed: s.peeksUsed + 1 }));
        return true;
      },
      recordMessage: () => {
        const earns = state.renownMessages < LOUNGE.renownMessagesPerDay;
        update((s) => ({ renownMessages: s.renownMessages + 1 }));
        return earns;
      },
      recordDuel: (record, stake, payout) => {
        const net = record.won ? payout - stake : -stake;
        update((s) => ({
          acDelta: s.acDelta + net,
          acEarned: s.acEarned + Math.max(0, net),
          streak: record.won ? s.streak + 1 : 0,
          seriesWins: s.seriesWins + (record.won ? 1 : 0),
          duels: [{ ...record, id: `duel-${Date.now()}`, at: Date.now() }, ...s.duels].slice(0, 20),
        }));
      },
      adjustAc: (amount) => update((s) => ({ acDelta: s.acDelta + amount, acEarned: s.acEarned + Math.max(0, amount) })),
      startCooldown: (opponentId) =>
        update((s) => ({ cooldowns: { ...s.cooldowns, [opponentId]: Date.now() + REMATCH_COOLDOWN_MS } })),
      bountyActionUsed: state.bountyActionDay === state.day,
      recordBounty: (characterSlug, outcome) =>
        update((s) => ({
          bountyActionDay: s.day,
          bountyOutcomes: { ...s.bountyOutcomes, [characterSlug]: outcome },
          bountiesClaimed: s.bountiesClaimed + (outcome === 'claimed' ? 1 : 0),
          standYourGround: s.standYourGround + (outcome === 'defended' ? 1 : 0),
        })),
      addBloodDebt: (hunterId, bounty) =>
        update((s) => ({
          bloodDebts: [
            { id: `bd-${Date.now()}`, hunterId, bounty, expiresAt: Date.now() + BOUNTY.revengeWindowMs, status: 'open' },
            ...s.bloodDebts,
          ],
        })),
      updateBloodDebt: (id, patch) =>
        update((s) => ({
          bloodDebts: s.bloodDebts.map((debt) => (debt.id === id ? { ...debt, ...patch } : debt)),
          revengeWins: s.revengeWins + (patch.status === 'won' ? 1 : 0),
        })),
      markYellowBelly: (playerId) =>
        update((s) => ({ yellowBelly: { ...s.yellowBelly, [playerId]: Date.now() + BOUNTY.yellowBellyMs } })),
      // Earned medals and progress come from the server.
      medalProgress: (() => {
        const earned = new Set(progression?.medals.map((m) => m.medal) ?? []);
        return {
          'cold-cocked': earned.has('COLD_COCKED') ? MEDALS[0].goal : Math.min(progression?.duelWinStreak ?? 0, MEDALS[0].goal),
          untouchable: earned.has('UNTOUCHABLE') ? MEDALS[1].goal : 0,
          'blood-debt': earned.has('BLOOD_DEBT') ? MEDALS[2].goal : 0,
          headhunter: earned.has('HEADHUNTER') ? MEDALS[3].goal : Math.min(progression?.bountiesClaimed ?? 0, MEDALS[3].goal),
        };
      })(),
    };
  }, [
    profile,
    token,
    me,
    characters,
    characterBySlug,
    summary,
    paymentCatalog,
    payments,
    progression,
    refreshProgression,
    socket,
    connected,
    slingerUsd,
    slingerHeld,
    refreshBank,
    lifetimeAc,
    posseOwned,
    priceOf,
    pay,
    state,
    update,
    peekLimit,
    peeksLeft,
  ]);

  return (
    <FrontierContext.Provider value={value}>
      <DuelHub>{children}</DuelHub>
      {paying && paymentCatalog ? (
        <Checkout
          key={paying.action.id}
          action={paying.action}
          catalog={paymentCatalog}
          token={token}
          refresh={refreshBank}
          params={paying.params}
          onClose={() => setPaying(null)}
          sandbox={sandbox}
          onSettled={(payment) => {
            if (sandbox && !SANDBOX_EFFECTS.includes(payment.action)) {
              // Nothing changed. The receipt is in the Bank's Sandbox list.
              toast.show({
                tone: 'info',
                eyebrow: 'Sandbox',
                title: `${payment.label} simulated`,
                message: 'No tokens moved and nothing was unlocked. See it under Bank, Receipts, Sandbox.',
              });
              return;
            }
            void refreshProgression();
            // A pardon changes faction and character: reload the passport so the whole app follows.
            if (payment.action === 'SYNDICATE_PARDON') {
              void api
                .me(token)
                .then(({ profile: next }) => setProfile(next))
                .catch(() => undefined);
            }
            paying.onSettled?.(payment);
          }}
          description={paying.description}
          context={paying.context}
        />
      ) : null}
    </FrontierContext.Provider>
  );
}

export function useFrontier() {
  const context = useContext(FrontierContext);
  if (!context) throw new Error('useFrontier must be used inside <FrontierProvider>');
  return context;
}
