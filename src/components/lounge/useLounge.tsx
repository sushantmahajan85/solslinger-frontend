'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/ui/Toast';
import { ApiError, api } from '@/lib/api';
import { type AvatarSkin, type MatchIdentity, themeFromSlug } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { clientId, send as sendEvent } from '@/lib/realtime';
import type { DrinkInvite, FactionTheme, LoungeMessage, LoungePin, LoungeState, PlayerCard, PrivateMessage, Rank } from '@/lib/types';

/** A player as the lounge screens show them. */
export interface LoungePlayer {
  id: string;
  username: string;
  faction: FactionTheme;
  characterSlug: string;
  rank: Rank;
  identity: MatchIdentity | null;
  skin: AvatarSkin | null;
  online: boolean;
  verified: boolean;
  renown: number;
  hasTeaser: boolean;
  /** Yellow-Belly until this time (ms), for ducking a revenge call-out. */
  yellowBellyUntil?: number;
}

export interface ChatMessage {
  id: string;
  /** 'me' or the sender's player id. */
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
  expiresAt: number;
  roomId: string | null;
}

export interface Room {
  id: string;
  playerId: string;
  open: boolean;
  messages: ChatMessage[];
}

export interface Pin {
  /** 'me' or the author's player id. */
  from: string;
  text: string;
  until: number;
}

interface LoungeValue {
  ready: boolean;
  connected: boolean;
  now: number;
  myId: string | null;
  players: LoungePlayer[];
  playerById: (id: string) => LoungePlayer | undefined;
  messages: ChatMessage[];
  invites: Invite[];
  rooms: Room[];
  activePin: Pin | null;
  blocked: LoungePlayer[];
  isBlocked: (id: string) => boolean;
  canvasUnlocked: string[];
  status: LoungeState['me'] | null;
  peeksLeft: number;
  peekLimit: number;
  send: (text: string) => void;
  sendInRoom: (roomId: string, text: string) => void;
  respond: (inviteId: string, accept: boolean) => Promise<void>;
  setRoomOpen: (roomId: string, open: boolean) => void;
  block: (id: string) => Promise<void>;
  unblock: (id: string) => Promise<void>;
  /** Returns the teaser link to show for 6 seconds, or null (with a toast) when the peek is refused. */
  peek: (id: string) => Promise<string | null>;
  inviteStatus: (invite: Invite) => InviteStatus;
  refresh: () => Promise<void>;
  refreshStatus: () => Promise<void>;
}

const LoungeContext = createContext<LoungeValue | null>(null);

export const toPlayer = (card: PlayerCard): LoungePlayer => ({
  id: card.id,
  username: card.username ?? 'Unnamed drifter',
  faction: themeFromSlug(card.faction?.slug ?? ''),
  characterSlug: card.character?.slug ?? '',
  rank: card.rank,
  identity: card.identity,
  skin: card.skin,
  online: card.online,
  verified: card.verified,
  renown: card.renown,
  hasTeaser: card.hasTeaser,
  yellowBellyUntil: card.yellowBellyUntil ? Date.parse(card.yellowBellyUntil) : undefined,
});

const toStatus = (status: DrinkInvite['status']) => status.toLowerCase() as InviteStatus;

/** Chat, drink invites, private rooms, the Megaphone and the block list, all from the server and kept live. */
export function LoungeProvider({ children }: { children: React.ReactNode }) {
  // The Frontier's shared live connection.
  const { token, socket, connected } = useFrontier();
  const toast = useToast();
  const [ready, setReady] = useState(false);
  const [myId, setMyId] = useState<string | null>(null);
  const [known, setKnown] = useState<Map<string, LoungePlayer>>(() => new Map());
  const [directory, setDirectory] = useState<string[]>([]);
  const [rawMessages, setRawMessages] = useState<LoungeMessage[]>([]);
  const [pin, setPin] = useState<LoungePin | null>(null);
  const [status, setStatus] = useState<LoungeState['me'] | null>(null);
  const [rawInvites, setRawInvites] = useState<DrinkInvite[]>([]);
  const [roomList, setRoomList] = useState<{ id: string; playerId: string }[]>([]);
  const [roomMessages, setRoomMessages] = useState<Record<string, PrivateMessage[]>>({});
  const [closedRooms, setClosedRooms] = useState<ReadonlySet<string>>(() => new Set());
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const myIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remember = useCallback((cards: PlayerCard[]) => {
    if (!cards.length) return;
    setKnown((current) => {
      const next = new Map(current);
      for (const card of cards) next.set(card.id, toPlayer(card));
      return next;
    });
  }, []);

  const loadRoomState = useCallback(async () => {
    const state = await api.lounge(token);
    myIdRef.current = state.me.id;
    setMyId(state.me.id);
    remember(state.messages.map((m) => m.from).concat(state.pin ? [state.pin.from] : []));
    setRawMessages(state.messages);
    setPin(state.pin);
    setStatus(state.me);
  }, [token, remember]);

  const loadDirectory = useCallback(async () => {
    const { players } = await api.directory(token);
    remember(players);
    setDirectory(players.map((p) => p.id));
  }, [token, remember]);

  const loadRooms = useCallback(async () => {
    const { rooms } = await api.rooms(token);
    remember(rooms.map((r) => r.with));
    setRoomList(rooms.map((r) => ({ id: r.id, playerId: r.with.id })));
    const entries = await Promise.all(rooms.map(async (r) => [r.id, (await api.roomMessages(token, r.id)).messages] as const));
    setRoomMessages(Object.fromEntries(entries));
  }, [token, remember]);

  const loadSocial = useCallback(async () => {
    const [{ invites }, { blocked }] = await Promise.all([api.drinks(token), api.blocks(token)]);
    remember(invites.flatMap((i) => [i.from, i.to]).concat(blocked.map((b) => b.player)));
    setRawInvites(invites);
    setBlockedIds(blocked.map((b) => b.player.id));
    await loadRooms();
  }, [token, remember, loadRooms]);

  const refresh = useCallback(async () => {
    try {
      await Promise.all([loadRoomState(), loadDirectory(), loadSocial()]);
      setReady(true);
    } catch (err) {
      toast.show({ tone: 'error', title: 'The lounge did not load', message: (err as Error).message });
    }
  }, [loadRoomState, loadDirectory, loadSocial, toast]);

  const refreshStatus = useCallback(async () => {
    await Promise.all([loadRoomState(), loadSocial()]).catch(() => undefined);
  }, [loadRoomState, loadSocial]);

  // Load on arrival and after every reconnect (events sent while offline are not replayed).
  useEffect(() => {
    if (!connected) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the lounge's server state
    void refresh();
  }, [connected, refresh]);

  // Time on the lounge screen earns daily points; the server counts it (once across tabs).
  useEffect(() => {
    if (!socket || !connected) return;
    socket.emit('lounge:enter', {});
    return () => {
      socket.emit('lounge:leave', {});
    };
  }, [socket, connected]);

  // Who is online changes all the time; the directory is reloaded every 20 seconds.
  useEffect(() => {
    const timer = window.setInterval(() => void loadDirectory().catch(() => undefined), 20_000);
    return () => window.clearInterval(timer);
  }, [loadDirectory]);

  // Live events.
  useEffect(() => {
    if (!socket) return;
    const onMessage = (message: LoungeMessage) => {
      remember([message.from]);
      setRawMessages((list) => (list.some((m) => m.id === message.id) ? list : [...list, message].slice(-100)));
    };
    const onPin = () => {
      void api
        .loungePin(token)
        .then(({ pin: next }) => {
          if (next) remember([next.from]);
          setPin(next);
        })
        .catch(() => undefined);
    };
    const onInvite = (invite: DrinkInvite) => {
      remember([invite.from, invite.to]);
      const mine = invite.from.id === myIdRef.current;
      setRawInvites((list) => [invite, ...list.filter((i) => i.id !== invite.id)]);
      if (!mine && invite.status === 'PENDING') {
        toast.show({ tone: 'info', eyebrow: 'Private bar invite', title: `${invite.from.username ?? 'Someone'} bought you a drink`, message: 'Answer it under Private Rooms.' });
      }
      if (mine && invite.status === 'ACCEPTED') {
        toast.show({ tone: 'success', eyebrow: 'Drink accepted', title: `${invite.to.username ?? 'They'} raised the glass`, message: 'A private room is open and their Profile Canvas is unlocked.' });
      }
      if (mine && invite.status === 'DECLINED') {
        toast.show({ tone: 'info', eyebrow: 'Drink declined', title: `${invite.to.username ?? 'They'} passed on the drink`, message: 'No hard feelings on the frontier.' });
      }
      if (invite.status === 'ACCEPTED') void loadRooms().catch(() => undefined);
    };
    const onRoomMessage = (message: PrivateMessage) => {
      setRoomMessages((current) => {
        const list = current[message.roomId];
        if (!list) {
          void loadRooms().catch(() => undefined);
          return current;
        }
        return list.some((m) => m.id === message.id) ? current : { ...current, [message.roomId]: [...list, message] };
      });
      // A new message reopens a room the player had closed.
      setClosedRooms((closed) => {
        if (!closed.has(message.roomId)) return closed;
        const next = new Set(closed);
        next.delete(message.roomId);
        return next;
      });
    };
    const onRefresh = () => void refresh();

    socket.on('lounge:message', onMessage);
    socket.on('lounge:pin', onPin);
    socket.on('drink:update', onInvite);
    socket.on('room:message', onRoomMessage);
    socket.on('lounge:refresh', onRefresh);
    return () => {
      socket.off('lounge:message', onMessage);
      socket.off('lounge:pin', onPin);
      socket.off('drink:update', onInvite);
      socket.off('room:message', onRoomMessage);
      socket.off('lounge:refresh', onRefresh);
    };
  }, [socket, token, remember, toast, loadRooms, refresh]);

  const fail = useCallback(
    (title: string) => (err: unknown) =>
      toast.show({ tone: 'error', title, message: err instanceof Error ? err.message : 'Try again in a moment.' }),
    [toast],
  );

  const value = useMemo<LoungeValue>(() => {
    const me = (id: string) => (id === myId ? 'me' : id);
    const blockedSet = new Set(blockedIds);
    const invites: Invite[] = rawInvites.map((invite) => {
      const out = invite.from.id === myId;
      return {
        id: invite.id,
        playerId: out ? invite.to.id : invite.from.id,
        direction: out ? 'out' : 'in',
        status: toStatus(invite.status),
        createdAt: Date.parse(invite.createdAt),
        expiresAt: Date.parse(invite.expiresAt),
        roomId: invite.roomId,
      };
    });
    const inviteStatus = (invite: Invite): InviteStatus =>
      invite.status === 'pending' && invite.expiresAt <= now ? 'expired' : invite.status;
    const peekLimit = status?.peeks.limit ?? 0;

    return {
      ready,
      connected,
      now,
      myId,
      players: directory.map((id) => known.get(id)).filter((p): p is LoungePlayer => Boolean(p)),
      playerById: (id) => known.get(id),
      messages: rawMessages.map((m) => ({
        id: String(m.id),
        from: me(m.from.id),
        text: m.body,
        at: Date.parse(m.at),
        earnedRenown: m.renown > 0,
      })),
      invites,
      rooms: roomList.map((room) => ({
        id: room.id,
        playerId: room.playerId,
        open: !closedRooms.has(room.id),
        messages: (roomMessages[room.id] ?? []).map((m) => ({ id: String(m.id), from: me(m.from), text: m.body, at: Date.parse(m.at) })),
      })),
      activePin: pin && Date.parse(pin.endsAt) > now ? { from: me(pin.from.id), text: pin.message, until: Date.parse(pin.endsAt) } : null,
      blocked: blockedIds.map((id) => known.get(id)).filter((p): p is LoungePlayer => Boolean(p)),
      isBlocked: (id) => blockedSet.has(id),
      // Canvases that opened for the player: drinks they bought that were accepted.
      canvasUnlocked: invites.filter((i) => i.direction === 'out' && i.status === 'accepted').map((i) => i.playerId),
      status,
      peekLimit,
      peeksLeft: Math.max(0, peekLimit - (status?.peeks.used ?? 0)),
      inviteStatus,
      refresh,
      refreshStatus,
      send: (text) => {
        sendEvent<LoungeMessage>(socket, 'lounge:send', { body: text, clientId: clientId() })
          .then((message) => {
            setRawMessages((list) => (list.some((m) => m.id === message.id) ? list : [...list, message].slice(-100)));
            if (message.renown > 0) {
              setStatus((s) => (s ? { ...s, renownMessages: { ...s.renownMessages, used: s.renownMessages.used + 1 } } : s));
            }
          })
          .catch(fail('Message not sent'));
      },
      sendInRoom: (roomId, text) => {
        sendEvent<PrivateMessage>(socket, 'room:send', { roomId, body: text, clientId: clientId() })
          .then((message) =>
            setRoomMessages((current) => {
              const list = current[roomId] ?? [];
              return list.some((m) => m.id === message.id) ? current : { ...current, [roomId]: [...list, message] };
            }),
          )
          .catch(fail('Message not sent'));
      },
      respond: async (inviteId, accept) => {
        try {
          await api.answerDrink(token, inviteId, accept);
        } catch (err) {
          fail(accept ? 'Could not accept the drink' : 'Could not decline the drink')(err);
        }
        await loadSocial().catch(() => undefined);
      },
      setRoomOpen: (roomId, open) =>
        setClosedRooms((closed) => {
          const next = new Set(closed);
          if (open) next.delete(roomId);
          else next.add(roomId);
          return next;
        }),
      block: async (id) => {
        await api.block(token, id).catch(fail('Could not block that player'));
        await refresh();
      },
      unblock: async (id) => {
        await api.unblock(token, id).catch(fail('Could not unblock that player'));
        await refresh();
      },
      peek: async (id) => {
        try {
          const result = await api.peek(token, id);
          setStatus((s) => (s ? { ...s, peeks: result.peeks } : s));
          return result.url;
        } catch (err) {
          if (err instanceof ApiError && err.code === 'PEEK_LIMIT') {
            toast.show({
              tone: 'info',
              title: 'No peeks left today',
              message: `You have used all ${peekLimit} teaser peeks. They refill at midnight Eastern Time${peekLimit < 15 ? ', or get 15 a day with the Posse Pass' : ''}.`,
            });
          } else if (err instanceof ApiError && err.code === 'NO_TEASER') {
            toast.show({ tone: 'info', title: 'No teaser photo yet', message: 'This outlaw has not put up a teaser photo.' });
          } else {
            fail('Peek not available')(err);
          }
          return null;
        }
      },
    };
  }, [
    ready,
    connected,
    now,
    myId,
    directory,
    known,
    rawMessages,
    rawInvites,
    roomList,
    roomMessages,
    closedRooms,
    pin,
    blockedIds,
    status,
    socket,
    token,
    toast,
    fail,
    refresh,
    refreshStatus,
    loadSocial,
  ]);

  return <LoungeContext.Provider value={value}>{children}</LoungeContext.Provider>;
}

export function useLounge() {
  const context = useContext(LoungeContext);
  if (!context) throw new Error('useLounge must be used inside <LoungeProvider>');
  return context;
}
