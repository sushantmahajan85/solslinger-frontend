'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useRef, useState } from 'react';
import { Avatar, CountdownRing, FactionBadge } from '@/components/frontier/ui';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { playerById } from '@/lib/frontier/mock';
import styles from './Lounge.module.css';

const FADE_MS = 600;

/** Shows a player's public teaser for exactly LOUNGE.peekDurationMs, then fades back to their avatar. */
export function FlashPeek({ playerId, onDone }: { playerId: string; onDone: () => void }) {
  const { characterBySlug, peeksLeft, peekLimit } = useFrontier();
  const player = playerById(playerId);
  const character = player ? characterBySlug(player.characterSlug) : null;
  const ref = useRef<HTMLDialogElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    const started = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const passed = time - started;
      setElapsed(passed);
      if (passed < LOUNGE.peekDurationMs + FADE_MS) frame = requestAnimationFrame(tick);
      else done.current();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!player) return null;
  const remaining = Math.max(0, LOUNGE.peekDurationMs - elapsed);
  const fading = elapsed >= LOUNGE.peekDurationMs;

  return (
    <dialog
      ref={ref}
      className={styles.peek}
      aria-label={`Teaser peek: ${player.username}`}
      onClose={() => done.current()}
      onClick={(event) => {
        if (event.target === ref.current) done.current();
      }}
    >
      <div className={styles.peekHalo} data-faction={player.faction} aria-hidden="true" />
      <div className={styles.peekCard} data-faction={player.faction} data-fading={fading}>
        <div className={styles.peekImage}>
          {character ? <img src={character.portrait.src} alt={`${player.username}'s public teaser`} width={character.portrait.width} height={character.portrait.height} /> : null}
          <span className={styles.peekBadge}>Public teaser</span>
        </div>
        <div className={styles.peekAvatar} aria-hidden={!fading}>
          <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={120} />
        </div>
        <div className={styles.peekFooter}>
          <CountdownRing ratio={remaining / LOUNGE.peekDurationMs} size={56}>
            <span className={styles.peekSeconds}>{Math.ceil(remaining / 1000)}</span>
          </CountdownRing>
          <div>
            <p className={styles.peekName}>{player.username}</p>
            <FactionBadge faction={player.faction} />
          </div>
          <p className={styles.peekLeft}>
            {peeksLeft}/{peekLimit} peeks left today
          </p>
        </div>
        <p className="visually-hidden" aria-live="polite">
          {fading ? 'Peek over' : `${Math.ceil(remaining / 1000)} seconds left`}
        </p>
      </div>
    </dialog>
  );
}
