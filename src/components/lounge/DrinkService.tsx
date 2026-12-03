'use client';

/* eslint-disable @next/next/no-img-element -- scene art must keep exact geometry */

import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useLounge } from './useLounge';
import styles from './DrinkService.module.css';

export interface DrinkServiceRequest {
  playerId: string;
  /** 'out': you bought it for them. 'in': they bought it for you. */
  direction: 'out' | 'in';
}

/** Full-screen moment: a barmaid carries the drink over from the bar and sets it down. Skippable at any time. */
export function DrinkService({ request, onDone }: { request: DrinkServiceRequest; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [served, setServed] = useState(false);
  const [still, setStill] = useState(false);
  const player = useLounge().playerById(request.playerId);
  const ready = served || still || reducedMotion;

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || reducedMotion) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    import('./waiterScene')
      .then(({ createWaiterScene }) => createWaiterScene(host, () => setServed(true)))
      .then((scene) => {
        if (cancelled) scene.destroy();
        else destroy = scene.destroy;
      })
      .catch(() => {
        // No WebGL: show the still picture instead.
        if (!cancelled) setStill(true);
      });
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [reducedMotion]);

  if (!player) return null;
  const mine = request.direction === 'in';
  const line = mine
    ? ready
      ? `“Compliments of ${player.username}.”`
      : `${player.username} bought you a drink`
    : ready
      ? `“I’ll see that ${player.username} gets it.”`
      : `A drink for ${player.username}`;

  return (
    <dialog
      ref={ref}
      className={styles.service}
      aria-label={mine ? `A drink from ${player.username}` : `A drink for ${player.username}`}
      onCancel={(event) => {
        event.preventDefault();
        onDone();
      }}
    >
      <div ref={hostRef} className={styles.stage} aria-hidden="true" />
      {still || reducedMotion ? <img src="/scene/barmaid.webp" alt="" className={styles.still} /> : null}
      <div className={styles.vignette} aria-hidden="true" />
      <button type="button" className={styles.skip} onClick={onDone}>
        Skip
      </button>
      <div className={styles.caption} data-ready={ready}>
        <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={52} />
        <div className={styles.words} aria-live="polite">
          <p className={styles.eyebrow}>{ready ? (mine ? 'Served' : 'Round sent') : 'Your round is on its way'}</p>
          <p className={styles.line}>{line}</p>
        </div>
        {ready ? <Button onClick={onDone}>{mine ? 'Raise the glass' : 'Tip your hat'}</Button> : null}
      </div>
    </dialog>
  );
}
