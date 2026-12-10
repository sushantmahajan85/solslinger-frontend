'use client';

import { StatePanel } from '@/components/ui/Status';
import { SplitBar } from './Split';
import type { BankData } from './useBankData';
import { WalletFunds } from './WalletFunds';
import styles from './Bank.module.css';

export function CounterTab({ data, token }: { data: BankData; token: string }) {
  const { catalog } = data;

  if (!catalog.mode) {
    return <StatePanel title="The counter is closed" message="Paid actions are not switched on yet." />;
  }

  return (
    <>
      {catalog.token.mint ? (
        <WalletFunds catalog={catalog} token={token} version={data.payments.length} />
      ) : (
        <p className={styles.banner}>
          Sandbox mode: signatures are simulated and no tokens move. 1 {catalog.token.symbol} = $
          {catalog.priceUsd.toFixed(2)}.
        </p>
      )}

      <section className={styles.card} aria-labelledby="split-heading">
        <div className={styles.cardHead}>
          <h2 id="split-heading" className={styles.cardTitle}>
            Where every payment goes
          </h2>
          <span className={styles.fine}>
            {catalog.mode === 'mainnet'
              ? 'The full amount goes to the founder vault; each share is recorded'
              : 'Burn and swaps are simulated'}
          </span>
        </div>
        <SplitBar split={catalog.split} />
      </section>
    </>
  );
}
