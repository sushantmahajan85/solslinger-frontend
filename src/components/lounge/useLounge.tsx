'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { randomBetween, readJson, writeJson } from '@/lib/frontier/hooks';
import { AMBIENT_CHATTER, INCOMING_INVITE, LOUNGE_MESSAGES, ROOM_REPLIES, playerById } from '@/lib/frontier/mock';

export interface ChatMessage {
  id: string;
  /** 'me' or a mock player id. */
  from: string;
  text: string;
  at: number;
  earnedRenown?: boolean;
}

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface Invite {
  id: string;
  playerId: string;
  direction: 'out' | 'in';
  status: InviteStatus;
  createdAt: number;
  /** Prototype: when the simulated recipient answers, and how. */
  respondAt?: number;
  outcome?: 'accepted' | 'declined' | 'ignored';
}

export interface Room {
  id: string;
  playerId: string;
  open: boolean;
  messages: ChatMessage[];
  replies: number;
}

export interface Pin {
  from: string;
  text: string;
  until: number;
}

interface Stored {
  messages: ChatMessage[];
  invites: Invite[];
  rooms: Room[];
  pin: Pin | null;
  canvasUnlocked: string[];
}

function seed(now: number): Stored {
  return {
    messages: LOUNGE_MESSAGES.map((m) => ({ id: m.id, from: m.playerId, text: m.text, at: now - m.minutesAgo * 60_000 })),
    invites: [
      {
        id: INCOMING_INVITE.id,
        playerId: INCOMING_INVITE.playerId,
        direction: 'in',
        status: 'pending',
        createdAt: now - INCOMING_INVITE.minutesAgo * 60_000,
      },
    ],
    rooms: [],
    pin: { from: 'pl-07', text: 'Gamblers ride to Whispering Widows at the stroke of eleven. Bring your stake.', until: now + 2.5 * 60_000 },
    canvasUnlocked: [],
  };
}

interface LoungeValue extends Stored {
  now: number;
  send: (text: string) => void;
  sendInRoom: (roomId: string, text: string) => void;
  inviteForDrink: (playerId: string) => void;
  respond: (inviteId: string, accept: boolean) => void;
  setRoomOpen: (roomId: string, open: boolean) => void;
  pinMessage: (text: string) => void;
  activePin: Pin | null;
  inviteStatus: (invite: Invite) => InviteStatus;
}

const LoungeContext = createContext<LoungeValue | null>(null);

/** Chat, drink invites, private rooms and the Megaphone. Saved on this device so a paid pin survives a page change. */
export function LoungeProvider({ children }: { children: React.ReactNode }) {
  const { me, isBlocked, recordMessage, state } = useFrontier();
  const toast = useToast();
  const key = `solslinger.lounge.${me.walletAddress}`;
  const [store, setStore] = useState<Stored>(() => readJson<Stored | null>(key, null) ?? seed(Date.now()));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => writeJson(key, store), [key, store]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // The room is never silent for long.
  useEffect(() => {
    let index = 0;
    const timer = window.setInterval(() => {
      const line = AMBIENT_CHATTER[index % AMBIENT_CHATTER.length];
      index += 1;
      setStore((s) => ({
        ...s,
        messages: [...s.messages, { id: `amb-${Date.now()}`, from: line.playerId, text: line.text, at: Date.now() }].slice(-80),
      }));
    }, 28_000);
    return () => window.clearInterval(timer);
  }, []);

  const openRoom = useCallback((s: Stored, playerId: string): Room[] => {
    const existing = s.rooms.find((r) => r.playerId === playerId);
    if (existing) return s.rooms.map((r) => (r.playerId === playerId ? { ...r, open: true } : r));
    const name = playerById(playerId)?.username ?? 'Your guest';
    return [
      {
        id: `room-${playerId}`,
        playerId,
        open: true,
        replies: 0,
        messages: [{ id: `sys-${Date.now()}`, from: 'system', text: `Private table opened with ${name}. Only the two of you can read this.`, at: Date.now() }],
      },
      ...s.rooms,
    ];
  }, []);

  // Resolve simulated answers to drink invites.
  useEffect(() => {
    const pending = store.invites.filter((i) => i.direction === 'out' && i.status === 'pending' && i.respondAt && i.outcome !== 'ignored');
    const timers = pending.map((invite) =>
      window.setTimeout(
        () => {
          const accepted = invite.outcome === 'accepted';
          setStore((s) => {
            const next: Stored = {
              ...s,
              invites: s.invites.map((i) => (i.id === invite.id ? { ...i, status: accepted ? 'accepted' : 'declined' } : i)),
            };
            if (accepted) {
              next.rooms = openRoom(s, invite.playerId);
              next.canvasUnlocked = s.canvasUnlocked.includes(invite.playerId) ? s.canvasUnlocked : [...s.canvasUnlocked, invite.playerId];
            }
            return next;
          });
          const name = playerById(invite.playerId)?.username ?? 'They';
          toast.show(
            accepted
              ? { tone: 'success', eyebrow: 'Drink accepted', title: `${name} raised the glass`, message: 'A private room is open and their Profile Canvas is unlocked.' }
              : { tone: 'info', eyebrow: 'Drink declined', title: `${name} passed on the drink`, message: 'No hard feelings on the frontier.' },
          );
        },
        Math.max(0, (invite.respondAt ?? 0) - Date.now()),
      ),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [store.invites, openRoom, toast]);

  const inviteStatus = useCallback(
    (invite: Invite): InviteStatus =>
      invite.status === 'pending' && now - invite.createdAt > LOUNGE.drinkInviteTtlMs ? 'expired' : invite.status,
    [now],
  );

  const value = useMemo<LoungeValue>(() => {
    const visible = (id: string) => id === 'me' || id === 'system' || !isBlocked(id);
    const activePin = store.pin && store.pin.until > now && visible(store.pin.from) ? store.pin : null;
    return {
      ...store,
      now,
      messages: store.messages.filter((m) => visible(m.from)),
      invites: store.invites.filter((i) => visible(i.playerId)),
      rooms: store.rooms.filter((r) => visible(r.playerId)),
      activePin,
      inviteStatus,
      send: (text) => {
        const earnedRenown = recordMessage();
        setStore((s) => ({
          ...s,
          messages: [...s.messages, { id: `me-${Date.now()}`, from: 'me', text, at: Date.now(), earnedRenown }].slice(-80),
        }));
        if (state.renownMessages + 1 === LOUNGE.renownMessagesPerDay) {
          toast.show({ tone: 'info', title: 'Renown capped for today', message: 'Keep talking: messages still post, they just stop earning Renown.' });
        }
      },
      sendInRoom: (roomId, text) => {
        setStore((s) => ({
          ...s,
          rooms: s.rooms.map((r) => (r.id === roomId ? { ...r, messages: [...r.messages, { id: `me-${Date.now()}`, from: 'me', text, at: Date.now() }] } : r)),
        }));
        // The guest answers after a beat.
        window.setTimeout(
          () =>
            setStore((s) => ({
              ...s,
              rooms: s.rooms.map((r) =>
                r.id === roomId
                  ? {
                      ...r,
                      replies: r.replies + 1,
                      messages: [...r.messages, { id: `re-${Date.now()}`, from: r.playerId, text: ROOM_REPLIES[r.replies % ROOM_REPLIES.length], at: Date.now() }],
                    }
                  : r,
              ),
            })),
          randomBetween([1_200, 2_600]),
        );
      },
      inviteForDrink: (playerId) => {
        const roll = Math.random();
        setStore((s) => ({
          ...s,
          invites: [
            {
              id: `inv-${Date.now()}`,
              playerId,
              direction: 'out',
              status: 'pending',
              createdAt: Date.now(),
              respondAt: Date.now() + randomBetween(LOUNGE.simulatedReplyMs),
              outcome: roll < 0.7 ? 'accepted' : roll < 0.9 ? 'declined' : 'ignored',
            },
            ...s.invites,
          ],
        }));
      },
      respond: (inviteId, accept) =>
        setStore((s) => {
          const invite = s.invites.find((i) => i.id === inviteId);
          if (!invite) return s;
          return {
            ...s,
            invites: s.invites.map((i) => (i.id === inviteId ? { ...i, status: accept ? 'accepted' : 'declined' } : i)),
            rooms: accept ? openRoom(s, invite.playerId) : s.rooms,
          };
        }),
      setRoomOpen: (roomId, open) => setStore((s) => ({ ...s, rooms: s.rooms.map((r) => (r.id === roomId ? { ...r, open } : r)) })),
      pinMessage: (text) => setStore((s) => ({ ...s, pin: { from: 'me', text, until: Date.now() + LOUNGE.megaphoneDurationMs } })),
    };
  }, [store, now, isBlocked, inviteStatus, recordMessage, state.renownMessages, toast, openRoom]);

  return <LoungeContext.Provider value={value}>{children}</LoungeContext.Provider>;
}

export function useLounge() {
  const context = useContext(LoungeContext);
  if (!context) throw new Error('useLounge must be used inside <LoungeProvider>');
  return context;
}
