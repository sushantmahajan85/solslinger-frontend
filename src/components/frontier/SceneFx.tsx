'use client';

import { useEffect, useRef } from 'react';
import { usePointerParallax } from '@/lib/usePointerParallax';
import { useReducedMotion } from '@/lib/useReducedMotion';
import styles from './SceneFx.module.css';

// Lantern centres in the saloon artwork, as % of the picture.
const LANTERNS: [number, number][] = [
  [14.6, 21],
  [34.4, 26.5],
  [65.9, 26.5],
  [85.7, 20.5],
];

// Fixed values (not random) so server and client render the same embers.
// [left %, size px, rise seconds, delay seconds, sideways drift px]
const EMBERS: [number, number, number, number, number][] = [
  [8, 3, 17, 0, 40],
  [19, 2, 21, -6, -30],
  [31, 4, 19, -11, 55],
  [44, 2, 24, -3, -45],
  [57, 3, 18, -9, 35],
  [68, 2, 23, -14, -25],
  [79, 4, 20, -5, 50],
  [91, 2, 25, -17, -40],
];

const SPARKS = 9;

/** The living room behind every module: lanterns, smoke, embers, all shifting gently with the pointer. */
export function SceneBackdrop({ scene }: { scene: string }) {
  const ref = useRef<HTMLDivElement>(null);
  usePointerParallax(ref, true, 0.06);
  return (
    <div ref={ref} className={styles.scene} data-scene={scene} aria-hidden="true">
      <div className={styles.art} />
      {scene === 'duels' ? <div className={styles.sun} /> : null}
      {scene === 'duels' ? <div className={styles.ridge} /> : null}
      <div className={styles.lanterns}>
        {LANTERNS.map(([x, y], i) => (
          <span key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -1.3}s` }} />
        ))}
      </div>
      <div className={styles.smoke} />
      <div className={styles.smoke} data-layer="2" />
      <div className={styles.shade} />
      <div className={styles.embers}>
        {EMBERS.map(([left, size, rise, delay, drift], i) => (
          <span
            key={i}
            style={
              {
                left: `${left}%`,
                width: size,
                height: size,
                animationDuration: `${rise}s`,
                animationDelay: `${delay}s`,
                '--drift': `${drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

/**
 * One listener for the whole screen, so every card reacts without its own handlers:
 * `[data-tilt]` leans toward the pointer, `[data-lit]` gets a lantern glow that follows it,
 * and pressing a control throws a few sparks.
 */
export function useSceneInteraction(ref: React.RefObject<HTMLElement | null>) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const root = ref.current;
    if (!root || reducedMotion) return;
    let tilted: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;

    const release = () => {
      tilted?.removeAttribute('data-tilting');
      ['--rx', '--ry', '--gx', '--gy'].forEach((name) => tilted?.style.removeProperty(name));
      tilted = null;
    };

    const apply = () => {
      frame = 0;
      if (!last) return;
      const target = last.target instanceof Element ? last.target : null;
      const lit = target?.closest<HTMLElement>('[data-lit]');
      if (lit) {
        const box = lit.getBoundingClientRect();
        lit.style.setProperty('--lx', `${last.clientX - box.left}px`);
        lit.style.setProperty('--ly', `${last.clientY - box.top}px`);
      }
      const next = last.pointerType === 'touch' ? null : (target?.closest<HTMLElement>('[data-tilt]') ?? null);
      if (next !== tilted) release();
      if (!next) return;
      tilted = next;
      const box = next.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (last.clientX - box.left) / box.width));
      const y = Math.min(1, Math.max(0, (last.clientY - box.top) / box.height));
      const reach = Number(next.dataset.tilt) || 9;
      next.setAttribute('data-tilting', '');
      next.style.setProperty('--rx', `${((0.5 - y) * reach * 2).toFixed(2)}deg`);
      next.style.setProperty('--ry', `${((x - 0.5) * reach * 2).toFixed(2)}deg`);
      next.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      next.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    };

    const onMove = (event: PointerEvent) => {
      last = event;
      frame ||= requestAnimationFrame(apply);
    };

    const onDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const control = target?.closest('button, a, label[data-checked], [role="button"]');
      // Dialogs sit in the browser's top layer, above anything drawn here.
      if (!control || control.closest('dialog') || (control as HTMLButtonElement).disabled) return;
      const burst = document.createElement('span');
      burst.className = styles.burst;
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      for (let i = 0; i < SPARKS; i++) {
        const spark = document.createElement('i');
        const angle = (i / SPARKS) * Math.PI * 2 + 0.4;
        const reach = 22 + (i % 3) * 13;
        spark.style.setProperty('--tx', `${Math.cos(angle) * reach}px`);
        spark.style.setProperty('--ty', `${Math.sin(angle) * reach}px`);
        burst.appendChild(spark);
      }
      document.body.appendChild(burst);
      window.setTimeout(() => burst.remove(), 650);
    };

    root.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('pointerleave', release);
    root.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', release);
      root.removeEventListener('pointerdown', onDown);
      cancelAnimationFrame(frame);
      release();
    };
  }, [ref, reducedMotion]);
}
