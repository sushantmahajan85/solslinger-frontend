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

/** One bar showing how every payment is divided, with its legend. */
export function SplitBar({ split }: { split: PaymentCatalog['split'] }) {
  return (
    <>
      <div
        className={styles.stacked}
        role="img"
        aria-label={split.map((s) => `${s.bps / 100}% ${s.label}`).join(', ')}
      >
        {split.map((s) => (
          <span key={s.leg} style={{ width: `${s.bps / 100}%`, background: SPLIT_COLORS[s.leg] }} />
        ))}
      </div>
      <ul className={styles.legend}>
        {split.map((s) => (
          <li key={s.leg}>
            <span className={styles.swatch} style={{ background: SPLIT_COLORS[s.leg] }} aria-hidden="true" />
            <strong>{s.bps / 100}%</strong> <span>{s.label}</span>
          </li>
        ))}
      </ul>
    </>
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
