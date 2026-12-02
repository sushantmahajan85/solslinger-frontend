'use client';

import { useState } from 'react';
import { Avatar, EmptyState, FactionBadge, Sheet, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { CloseIcon, GlassIcon, ImageIcon, SendIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatAgo, formatShortDuration } from '@/lib/frontier/hooks';
import { playerById } from '@/lib/frontier/mock';
import type { LoungeActions } from './LoungeScreen';
import { useLounge, type InviteStatus, type Room } from './useLounge';
import styles from './Lounge.module.css';

const STATUS_LABEL: Record<InviteStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
};

function RoomCard({ room }: { room: Room }) {
  const { me } = useFrontier();
  const { sendInRoom, setRoomOpen, now } = useLounge();
  const [draft, setDraft] = useState('');
  const guest = playerById(room.playerId);
  if (!guest) return null;

  return (
    <article className={styles.room} data-faction={guest.faction} aria-labelledby={`${room.id}-title`}>
      <header className={styles.roomHead}>
        <Avatar slug={guest.characterSlug} faction={guest.faction} name={guest.username} size={32} />
        <div className={styles.roomTitle}>
          <h3 id={`${room.id}-title`}>{guest.username}</h3>
          <span className={f.fine}>Private table · 1-to-1</span>
        </div>
        <button type="button" className={f.iconSquare} aria-label={`Close room with ${guest.username}`} onClick={() => setRoomOpen(room.id, false)}>
          <CloseIcon size={16} />
        </button>
      </header>
      <ol className={styles.roomFeed} aria-live="polite">
        {room.messages.map((message) => (
          <li key={message.id} data-from={message.from === 'me' ? 'me' : message.from === 'system' ? 'system' : 'guest'}>
            {message.from === 'system' ? null : <span className={styles.roomAuthor}>{message.from === 'me' ? me.username : guest.username}</span>}
            <span>{message.text}</span>
            <time className={f.fine}>{formatAgo(now - message.at)}</time>
          </li>
        ))}
      </ol>
      <form
        className={styles.roomComposer}
        onSubmit={(event) => {
          event.preventDefault();
          const text = draft.trim();
          if (!text) return;
          sendInRoom(room.id, text);
          setDraft('');
        }}
      >
        <input
          className={f.input}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Message ${guest.username}`}
          aria-label={`Message ${guest.username}`}
          maxLength={LOUNGE.messageMaxLength}
        />
        <button type="submit" className={f.iconSquare} aria-label="Send" disabled={!draft.trim()}>
          <SendIcon size={16} />
        </button>
      </form>
    </article>
  );
}

export function PrivateRooms({ actions }: { actions: LoungeActions }) {
  const { invites, rooms, inviteStatus, respond, setRoomOpen, now } = useLounge();
  const toast = useToast();
  const [drinksOpen, setDrinksOpen] = useState(false);
  const open = rooms.filter((r) => r.open);
  const closed = rooms.filter((r) => !r.open);
  const incoming = invites.filter((i) => i.direction === 'in');
  const outgoing = invites.filter((i) => i.direction === 'out');
  const pendingIn = incoming.filter((i) => inviteStatus(i) === 'pending').length;

  return (
    <div className={styles.roomsLayout}>
      <header className={styles.roomsHead}>
        <div className={styles.roomsHeading}>
          <h2 className={f.panelTitle}>Open rooms</h2>
          <p className={f.fine}>
            {open.length} open · several can run at once
          </p>
        </div>
        <button
          type="button"
          className={styles.drinkBell}
          aria-label={pendingIn ? `Drinks bought for you, ${pendingIn} waiting` : 'Drinks bought for you'}
          aria-expanded={drinksOpen}
          aria-haspopup="dialog"
          onClick={() => setDrinksOpen(true)}
        >
          <span className={styles.drinkBellIcon}>
            <GlassIcon size={16} />
            {pendingIn ? <span className={styles.drinkDot} aria-hidden="true" /> : null}
          </span>
          <span className={styles.drinkBellText}>Drinks</span>
          {pendingIn ? <span className={styles.drinkCount}>{pendingIn}</span> : null}
        </button>
      </header>

      <div className={styles.roomsBody}>
        {open.length ? (
          <div className={styles.roomGrid}>
            {open.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </div>
        ) : (
          <div className={styles.roomsEmpty}>
            <EmptyState
              icon={<GlassIcon size={20} />}
              title="No private tables yet"
              message="Buy an outlaw a drink from their profile. If they accept, your room opens here."
            />
          </div>
        )}
        {closed.length ? (
          <div className={styles.closedRooms}>
            <p className={f.fieldLabel}>Closed rooms</p>
            <div className={f.row}>
              {closed.map((room) => (
                <Button key={room.id} variant="secondary" onClick={() => setRoomOpen(room.id, true)}>
                  Reopen · {playerById(room.playerId)?.username}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <Sheet side open={drinksOpen} onClose={() => setDrinksOpen(false)} eyebrow="Private rooms" title="Drinks">
        <section className={styles.drinkSection} aria-labelledby="incoming-title">
          <div className={styles.drinkSectionHead}>
            <h3 id="incoming-title" className={f.panelSubtitle}>
              Drinks bought for you
            </h3>
            {pendingIn ? <span className={styles.drinkCount}>{pendingIn} new</span> : null}
          </div>
          {incoming.length ? (
            <ul className={styles.inviteList}>
              {incoming.map((invite) => {
                const player = playerById(invite.playerId);
                const status = inviteStatus(invite);
                if (!player) return null;
                return (
                  <li key={invite.id}>
                    <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={36} />
                    <div className={styles.inviteBody}>
                      <button type="button" className={styles.nameButton} onClick={() => actions.openPlayer(player.id)}>
                        {player.username}
                      </button>
                      <span className={f.fine}>
                        Sent you a drink · {formatAgo(now - invite.createdAt)}
                        {status === 'pending' ? ` · expires in ${formatShortDuration(invite.createdAt + LOUNGE.drinkInviteTtlMs - now)}` : ''}
                      </span>
                      {status === 'pending' ? (
                        <div className={f.row}>
                          <Button
                            onClick={() => {
                              respond(invite.id, true);
                              setDrinksOpen(false);
                              actions.serve({ playerId: player.id, direction: 'in' });
                              toast.show({ tone: 'success', title: `Room open with ${player.username}`, message: 'They can now see your Profile Canvas.' });
                            }}
                          >
                            Accept
                          </Button>
                          <Button variant="ghost" onClick={() => respond(invite.id, false)}>
                            Decline
                          </Button>
                        </div>
                      ) : (
                        <div className={f.row}>
                          <span className={styles.statusPill} data-status={status}>
                            {STATUS_LABEL[status]}
                          </span>
                          {status === 'accepted' ? (
                            <button type="button" className={styles.textButton} onClick={() => actions.serve({ playerId: player.id, direction: 'in' })}>
                              <GlassIcon size={14} /> Watch again
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={f.fine}>Nobody has bought you a round yet.</p>
          )}
        </section>

        <section className={styles.drinkSection} aria-labelledby="outgoing-title">
          <h3 id="outgoing-title" className={f.panelSubtitle}>
            Drinks you bought
          </h3>
          {outgoing.length ? (
            <ul className={styles.inviteList}>
              {outgoing.map((invite) => {
                const player = playerById(invite.playerId);
                const status = inviteStatus(invite);
                if (!player) return null;
                return (
                  <li key={invite.id}>
                    <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={36} />
                    <div className={styles.inviteBody}>
                      <span className={styles.inviteName}>
                        {player.username} <FactionBadge faction={player.faction} compact />
                      </span>
                      <span className={f.fine}>
                        {formatAgo(now - invite.createdAt)}
                        {status === 'pending' ? ` · expires in ${formatShortDuration(invite.createdAt + LOUNGE.drinkInviteTtlMs - now)}` : ''}
                      </span>
                      <div className={f.row}>
                        <span className={styles.statusPill} data-status={status}>
                          {STATUS_LABEL[status]}
                        </span>
                        {status === 'accepted' ? (
                          <button type="button" className={styles.textButton} onClick={() => actions.viewCanvas(player.id)}>
                            <ImageIcon size={14} /> View canvas
                          </button>
                        ) : null}
                        <button type="button" className={styles.textButton} onClick={() => actions.serve({ playerId: player.id, direction: 'out' })}>
                          <GlassIcon size={14} /> Watch again
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={f.fine}>Open a player&apos;s profile and choose “Buy This Outlaw a Drink”.</p>
          )}
        </section>
      </Sheet>
    </div>
  );
}
