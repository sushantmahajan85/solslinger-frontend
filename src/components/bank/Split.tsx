'use client';

import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { PaymentCatalog, SplitLegId } from '@/lib/types';
import styles from './Bank.module.css';

// Chosen to differ in lightness as well as hue; every use also carries a text label.
export const SPLIT_COLORS: Record<SplitLegId, string> = {
  BURN: '#e0735c',
  USDY: '#7fb2e5',
  PAXG: '#e5c77f',
  SOL: '#b79bf0',
  REWARD_POOL: '#57c7b6',
};

interface Leg {
  leg: SplitLegId;
  bps: number;
  amount: string;
}

const labelsOf = (split: PaymentCatalog['split']) => new Map(split.map((s) => [s.leg, s.label]));

/** Flips to true the first time the element is mostly on screen. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Counts a percentage up from zero, after `delay` ms. */
function CountUp({ value, run, delay }: { value: number; run: boolean; delay: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!run) return;
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now() + (instant ? 0 : delay);
    const duration = instant ? 0 : 800;
    let frame = 0;
    const tick = (now: number) => {
      const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      setShown(value * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, value, delay]);
  return <>{Number.isInteger(value) ? Math.round(shown) : shown.toFixed(1)}%</>;
}

/** One bar showing how every payment is divided, with its legend. Fills in when scrolled into view. */
export function SplitBar({ split }: { split: PaymentCatalog['split'] }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [active, setActive] = useState<SplitLegId | null>(null);
  const hover = (leg: SplitLegId | null) => ({
    onMouseEnter: () => setActive(leg),
    onMouseLeave: () => setActive(null),
  });
  const stateOf = (leg: SplitLegId) => ({
    'data-active': active === leg || undefined,
    'data-dim': (active !== null && active !== leg) || undefined,
  });

  return (
    <div ref={ref} className={styles.splitViz} data-run={seen}>
      <div
        className={styles.stacked}
        role="img"
        aria-label={split.map((s) => `${s.bps / 100}% ${s.label}`).join(', ')}
      >
        {split.map((s, i) => (
          <span
            key={s.leg}
            {...hover(s.leg)}
            {...stateOf(s.leg)}
            style={
              { '--w': `${s.bps / 100}%`, '--i': i, background: SPLIT_COLORS[s.leg], color: SPLIT_COLORS[s.leg] } as CSSProperties
            }
          />
        ))}
      </div>
      <ul className={styles.legend}>
        {split.map((s, i) => (
          <li key={s.leg} {...hover(s.leg)} {...stateOf(s.leg)} style={{ '--i': i } as CSSProperties}>
            <span className={styles.swatch} style={{ background: SPLIT_COLORS[s.leg] }} aria-hidden="true" />
            <strong>
              <CountUp value={s.bps / 100} run={seen} delay={i * 140 + 300} />
            </strong>{' '}
            <span>{s.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The amount going to each destination. */
export function SplitList({ split, legs, symbol }: { split: PaymentCatalog['split']; legs: Leg[]; symbol: string }) {
  const labels = labelsOf(split);
  return (
    <ul className={styles.legList}>
      {legs.map((leg) => (
        <li key={leg.leg}>
          <span className={styles.swatch} style={{ background: SPLIT_COLORS[leg.leg] }} aria-hidden="true" />
          <span className={styles.legName}>
            {leg.bps / 100}% {labels.get(leg.leg) ?? leg.leg}
          </span>
          <strong className={styles.number}>
            {leg.amount} {symbol}
          </strong>
        </li>
      ))}
    </ul>
  );
}
