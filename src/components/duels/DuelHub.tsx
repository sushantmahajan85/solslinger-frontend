'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Avatar, FactionBadge, RankBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { themeFromSlug } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatCredits } from '@/lib/format';
import { send } from '@/lib/realtime';
import type { DuelRoundEvent, DuelSeriesCard, PlayerCard } from '@/lib/types';

export const TIER_LABEL: Record<DuelSeriesCard['tier'], string> = {
  STREET: 'Street Scrap',
  SALOON: 'Saloon Table',
  HIGH: 'High-Roller Showdown',
};

export interface DuelResultEvent extends DuelSeriesCard {
  reason: string;
  medals?: { userId: string; medal: string }[];
  bounty?: { id: string; status: 'CLAIMED' | 'DEFENDED'; ac: number; paid: number } | null;
  revenge?: { id: string; status: 'WON' | 'LOST' } | null;
}

interface DuelHubValue {
  myId: string | null;
  incoming: DuelSeriesCard[];
  outgoing: DuelSeriesCard | null;
  live: DuelSeriesCard | null;
  round: DuelRoundEvent | null;
  /** True between DRAW! and the round's result. */
  drawn: boolean;
  result: DuelResultEvent | null;
  challenge: (opponentId: string, tier: DuelSeriesCard['tier']) => Promise<DuelSeriesCard>;
  callOut: (revengeId: string) => Promise<DuelSeriesCard>;
  huntStarted: (card: DuelSeriesCard) => void;
  accept: (seriesId: string) => Promise<void>;
  decline: (seriesId: string) => Promise<void>;
  shoot: () => void;
  forfeit: () => Promise<void>;
  clearResult: () => void;
  /** The other duellist of a series, from the player's point of view. */
  rivalOf: (card: DuelSeriesCard) => PlayerCard;
}

const DuelHubContext = createContext<DuelHubValue | null>(null);

/**
 * Duels for the whole Frontier: incoming challenges show on any screen, a started duel opens the Duels
 * page, and every round is driven by the server's events.
 */
export function DuelHub({ children }: { children: React.ReactNode }) {
  const { socket, progression, refreshBank, refreshProgression } = useFrontier();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const myId = progression?.id ?? null;
  const [incoming, setIncoming] = useState<DuelSeriesCard[]>([]);
  const [outgoing, setOutgoing] = useState<DuelSeriesCard | null>(null);
  const [live, setLive] = useState<DuelSeriesCard | null>(null);
  const [round, setRound] = useState<DuelRoundEvent | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [result, setResult] = useState<DuelResultEvent | null>(null);

  const rivalOf = useCallback((card: DuelSeriesCard) => (card.challenger.id === myId ? card.opponent : card.challenger), [myId]);

  useEffect(() => {
    if (!socket) return;
    const onInvite = (card: DuelSeriesCard) => {
      if (card.opponent.id === myId) {
        setIncoming((list) => [card, ...list.filter((c) => c.id !== card.id)]);
      } else if (card.challenger.id === myId) {
        setOutgoing(card);
      }
    };
    const onUpdate = (card: DuelSeriesCard) => {
      setIncoming((list) => list.filter((c) => c.id !== card.id));
      setOutgoing((current) => (current?.id === card.id ? null : current));
      if (card.challenger.id === myId && (card.status === 'DECLINED' || card.status === 'EXPIRED')) {
        toast.show({
          tone: 'info',
          title: card.status === 'DECLINED' ? `${card.opponent.username ?? 'They'} declined` : 'No answer',
          message: card.kind === 'REVENGE' ? 'They ducked your call-out: the Coward Tax has been paid to you.' : 'The challenge has closed.',
        });
        if (card.kind === 'REVENGE') void refreshBank();
      }
    };
    const onStart = (card: DuelSeriesCard) => {
      setIncoming((list) => list.filter((c) => c.id !== card.id));
      setOutgoing(null);
      setResult(null);
      setRound(null);
      setDrawn(false);
      setLive(card);
      void refreshBank();
    };
    const onRound = (event: DuelRoundEvent) => {
      setRound(event);
      if (event.phase === 'result') setDrawn(false);
    };
    const onDraw = (event: { seriesId: string; n: number }) => {
      setRound((current) => (current && current.seriesId === event.seriesId ? { ...current, n: event.n, phase: 'draw' } : current));
      setDrawn(true);
    };
    const onResult = (event: DuelResultEvent) => {
      setLive(null);
      setDrawn(false);
      setResult(event);
      void refreshBank();
      void refreshProgression();
    };
    const onHighRoller = (event: { winner: PlayerCard; loser: PlayerCard; payout: number }) => {
      if (event.winner.id === myId || event.loser.id === myId) return;
      toast.show({
        tone: 'success',
        eyebrow: 'High-Roller Showdown',
        title: `${event.winner.username ?? 'An outlaw'} won ${formatCredits(event.payout)} AC`,
        message: `${event.loser.username ?? 'Their rival'} walks out lighter.`,
        duration: 8000,
      });
    };
    const onRevenge = () => {
      void refreshBank();
      void refreshProgression();
    };

    socket.on('duel:invite', onInvite);
    socket.on('duel:update', onUpdate);
    socket.on('duel:start', onStart);
    socket.on('duel:round', onRound);
    socket.on('duel:draw', onDraw);
    socket.on('duel:result', onResult);
    socket.on('duel:highroller', onHighRoller);
    socket.on('revenge:update', onRevenge);
    return () => {
      socket.off('duel:invite', onInvite);
      socket.off('duel:update', onUpdate);
      socket.off('duel:start', onStart);
      socket.off('duel:round', onRound);
      socket.off('duel:draw', onDraw);
      socket.off('duel:result', onResult);
      socket.off('duel:highroller', onHighRoller);
      socket.off('revenge:update', onRevenge);
    };
  }, [socket, myId, toast, refreshBank, refreshProgression]);

  // A started duel is played on the Duels page, wherever the player was.
  useEffect(() => {
    if (live && pathname !== '/duels') router.push('/duels');
  }, [live, pathname, router]);

  const value = useMemo<DuelHubValue>(
    () => ({
      myId,
      incoming,
      outgoing,
      live,
      round,
      drawn,
      result,
      rivalOf,
      challenge: async (opponentId, tier) => {
        const card = await send<DuelSeriesCard>(socket, 'duel:challenge', { opponentId, tier });
        setOutgoing(card);
        return card;
      },
      callOut: async (revengeId) => {
        const card = await send<DuelSeriesCard>(socket, 'revenge:call-out', { revengeId });
        setOutgoing(card);
        return card;
      },
      huntStarted: (card) => setOutgoing(card),
      accept: async (seriesId) => {
        await send(socket, 'duel:accept', { seriesId });
      },
      decline: async (seriesId) => {
        await send(socket, 'duel:decline', { seriesId });
        setIncoming((list) => list.filter((c) => c.id !== seriesId));
        setOutgoing((current) => (current?.id === seriesId ? null : current));
      },
      shoot: () => {
        if (!live || !round) return;
        void send(socket, 'duel:shoot', { seriesId: live.id, n: round.n }).catch(() => undefined);
      },
      forfeit: async () => {
        if (live) await send(socket, 'duel:forfeit', { seriesId: live.id });
      },
      clearResult: () => setResult(null),
    }),
    [myId, incoming, outgoing, live, round, drawn, result, rivalOf, socket],
  );

  const invite = incoming[0];
  const challenger = invite?.challenger;

  return (
    <DuelHubContext.Provider value={value}>
      {children}
      {invite && challenger && !live ? (
        <Dialog
          open
          onClose={() => undefined}
          locked
          themed
          eyebrow={invite.kind === 'REVENGE' ? 'Blood Debt · call-out' : invite.kind === 'BOUNTY' ? 'Bounty hunter at the door' : 'Duel challenge'}
          title={`${challenger.username ?? 'An outlaw'} calls you out`}
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() =>
                  void value.decline(invite.id).catch((err: Error) => toast.show({ tone: 'error', title: 'Could not decline', message: err.message }))
                }
              >
                Decline
              </Button>
              <Button
                onClick={() =>
                  void value.accept(invite.id).catch((err: Error) => toast.show({ tone: 'error', title: 'Could not accept', message: err.message }))
                }
              >
                Accept the duel
              </Button>
            </>
          }
        >
          <div className={f.row} data-faction={themeFromSlug(challenger.faction?.slug ?? '')}>
            <Avatar slug={challenger.character?.slug ?? ''} faction={themeFromSlug(challenger.faction?.slug ?? '')} name={challenger.username ?? '?'} size={56} />
            <div className={f.stackSm}>
              <strong>{challenger.username}</strong>
              <div className={f.row}>
                <FactionBadge faction={themeFromSlug(challenger.faction?.slug ?? '')} />
                <RankBadge rank={challenger.rank} />
              </div>
            </div>
          </div>
          <p className={f.muted}>
            {TIER_LABEL[invite.tier]} · your stake {formatCredits(invite.opponentStake)} AC, theirs {formatCredits(invite.challengerStake)} AC. Best two of three;
            the winner takes the pot minus the 10% County Tax.
          </p>
          {invite.kind === 'REVENGE' ? (
            <p className={f.warning}>
              You took their bounty. Declining, letting this ring out or leaving now costs you the Coward Tax and a Yellow-Belly mark for 24 hours.
            </p>
          ) : null}
          {invite.kind === 'BOUNTY' ? <p className={f.note}>Win and you keep your bounty plus 25% (Stand Your Ground).</p> : null}
        </Dialog>
      ) : null}
    </DuelHubContext.Provider>
  );
}

export function useDuelHub() {
  const context = useContext(DuelHubContext);
  if (!context) throw new Error('useDuelHub must be used inside <DuelHub>');
  return context;
}
