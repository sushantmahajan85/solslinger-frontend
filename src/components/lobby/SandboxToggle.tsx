'use client';

import { useSandbox } from '@/lib/sandbox';
import styles from './Lobby.module.css';

/**
 * The Sandbox switch: while it is on, buying at the counter simulates the payment. No wallet prompt and no tokens move.
 * A Posse Pass or a Pardon still takes effect, under the same rules; a drink or a pin changes nothing. The receipts
 * go to the Sandbox list in the Bank, apart from the real ones.
 */
export function SandboxToggle() {
  const [on, setOn] = useSandbox();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={styles.sandbox}
      data-on={on || undefined}
      title="Simulate counter payments: no tokens move. A Posse Pass or Pardon still takes effect"
      onClick={() => setOn(!on)}
    >
      <span className={styles.sandboxTrack} aria-hidden="true">
        <span className={styles.sandboxThumb} />
      </span>
      <span className={styles.sandboxLabel}>{on ? 'Sandbox on' : 'Sandbox'}</span>
    </button>
  );
}
