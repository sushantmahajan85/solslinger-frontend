'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Avatar, FactionBadge, PlayerName, ProgressBar, RankBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { CloseIcon, EyeIcon, MegaphoneIcon, SendIcon } from '@/components/ui/Icons';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatAgo, formatShortDuration } from '@/lib/frontier/hooks';
import { playerById } from '@/lib/frontier/mock';
import type { LoungeActions } from './LoungeScreen';
import { Megaphone } from './Megaphone';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

export function LiveLounge({ actions }: { actions: LoungeActions }) {
  const { me, players, state } = useFrontier();
  const { messages, activePin, now, send } = useLounge();
  const [draft, setDraft] = useState('');
  const feedRef = useRef<HTMLOListElement>(null);
  const online = players.filter((p) => p.online);
  const renown = Math.min(state.renownMessages, LOUNGE.renownMessagesPerDay);

  // Keep the newest message in view.
  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [messages.length]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    send(text);
    setDraft('');
  };

  const pinAuthor = activePin ? (activePin.from === 'me' ? null : playerById(activePin.from)) : null;

  return (
    <section data-lit className={`${f.panel} ${styles.chatPanel}`} aria-labelledby="chat-title">
      <header className={styles.chatHead}>
        <div className={f.stackSm}>
          <p className={f.eyebrow}>The Bloody Raven · Public</p>
          <h2 id="chat-title" className={f.panelTitle}>
            Saloon floor
          </h2>
        </div>
        <div className={styles.chatMeta}>
          <span className={`${f.chip} ${f.chipSuccess}`}>
            <span className={f.onlineDot} data-online="true" aria-hidden="true" />
            {online.length + 1} online
          </span>
          <div className={styles.renown}>
            <span className={f.fine}>
              Renown messages:{' '}
              <strong className={f.number}>
                {renown} / {LOUNGE.renownMessagesPerDay}
              </strong>
            </span>
            <ProgressBar value={renown / LOUNGE.renownMessagesPerDay} label="Renown messages today" />
          </div>
        </div>
      </header>

      {activePin ? (
        <div className={styles.pinned} role="status">
          <MegaphoneIcon size={18} />
          <div className={styles.pinnedBody}>
            <p className={styles.pinnedFrom}>{pinAuthor ? pinAuthor.username : `${me.username} (you)`} · Megaphone Pin</p>
            <p className={styles.pinnedText}>{activePin.text}</p>
          </div>
          <span className={`${styles.pinnedTime} ${f.mono}`}>{formatShortDuration(activePin.until - now)}</span>
        </div>
      ) : null}

      <ol ref={feedRef} className={styles.feed} aria-label="Lounge messages" aria-live="polite">
        {messages.map((message) => {
          const mine = message.from === 'me';
          const player = mine ? null : playerById(message.from);
          const name = mine ? me.username : (player?.username ?? 'Stranger');
          const faction = mine ? me.faction : (player?.faction ?? 'outlaws');
          const slug = mine ? me.characterSlug : (player?.characterSlug ?? '');
          return (
            <li key={message.id} className={styles.message} data-mine={mine}>
              {mine ? (
                <Avatar slug={slug} faction={faction} name={name} size={36} />
              ) : (
                <button type="button" className={styles.avatarButton} onClick={() => actions.peek(message.from)} aria-label={`Flash peek ${name}`}>
                  <Avatar slug={slug} faction={faction} name={name} size={36} />
                </button>
              )}
              <div className={styles.messageBody}>
                <div className={styles.messageMeta}>
                  {mine ? (
                    <PlayerName name={`${name} (you)`} verified={me.verified} />
                  ) : (
                    <button type="button" className={styles.nameButton} onClick={() => actions.openPlayer(message.from)}>
                      <PlayerName name={name} verified={player?.verified} yellowBellyUntil={state.yellowBelly[message.from]} now={now} />
                    </button>
                  )}
                  <FactionBadge faction={faction} compact />
                  {player ? <RankBadge rank={player.rank} /> : <RankBadge rank={me.rank} />}
                  <time className={f.fine} dateTime={new Date(message.at).toISOString()}>
                    {formatAgo(now - message.at)}
                  </time>
                  {mine && message.earnedRenown ? <span className={styles.renownTag}>+Renown</span> : null}
                </div>
                <p className={styles.messageText}>{message.text}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <form className={styles.composer} onSubmit={submit}>
        <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={36} />
        <label className="visually-hidden" htmlFor="lounge-input">
          Message the lounge as {me.username}
        </label>
        <input
          id="lounge-input"
          className={`${f.input} ${styles.composerInput}`}
          value={draft}
          maxLength={LOUNGE.messageMaxLength}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Say something, ${me.username}…`}
          autoComplete="off"
        />
        <span className={`${f.fine} ${styles.counter}`} aria-hidden="true">
          {draft.length}/{LOUNGE.messageMaxLength}
        </span>
        <Button type="submit" disabled={!draft.trim()} icon={<SendIcon size={16} />}>
          Send
        </Button>
      </form>
      {renown >= LOUNGE.renownMessagesPerDay ? <p className={f.fine}>Renown is capped for today. Messages still post; no cooldown.</p> : null}
    </section>
  );
}

/** The lounge's right column, kept beside every lounge tab: who is at the bar, and the Megaphone. */
export function LoungeSidebar({ actions, onClose }: { actions: LoungeActions; onClose?: () => void }) {
  const { players, state, peeksLeft, peekLimit, posseOwned } = useFrontier();
  const { now } = useLounge();
  const online = players.filter((p) => p.online);

  return (
    <aside id="lounge-bar" className={styles.loungeSide} aria-label="At the bar">
      <span className={styles.barGrip} aria-hidden="true" />
      <section data-lit className={`${f.panel} ${styles.barPanel}`} aria-labelledby="online-title">
        <div className={f.panelHead}>
          <h2 id="online-title" className={f.panelSubtitle}>
            At the bar
          </h2>
          <div className={styles.barHeadEnd}>
            <span className={f.chip}>
              <EyeIcon size={12} /> {peeksLeft}/{peekLimit} peeks
            </span>
            {onClose ? (
              <button type="button" className={styles.barClose} aria-label="Close at the bar" onClick={onClose}>
                <CloseIcon size={16} />
              </button>
            ) : null}
          </div>
        </div>
        <p className={f.fine}>Tap an avatar for a 6-second teaser peek. Tap a name to open their profile.</p>
        <div className={styles.barScroll}>
          <ul className={styles.onlineList}>
            {online.map((player) => (
              <li key={player.id}>
                <button type="button" className={styles.avatarButton} onClick={() => actions.peek(player.id)} aria-label={`Flash peek ${player.username}`}>
                  <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={34} />
                </button>
                <button type="button" className={styles.onlineName} onClick={() => actions.openPlayer(player.id)}>
                  <PlayerName name={player.username} verified={player.verified} yellowBellyUntil={state.yellowBelly[player.id]} now={now} />
                  <span className={f.fine}>{player.rank.charAt(0) + player.rank.slice(1).toLowerCase()}</span>
                </button>
                <FactionBadge faction={player.faction} compact />
              </li>
            ))}
          </ul>
          {!posseOwned ? (
            <p className={f.fine}>
              Free players get {LOUNGE.peeksPerDay.free} peeks a day. <Link href="/profile#posse">Posse Pass</Link> raises it to {LOUNGE.peeksPerDay.posse}.
            </p>
          ) : null}
        </div>
      </section>
      <Megaphone />
    </aside>
  );
}
