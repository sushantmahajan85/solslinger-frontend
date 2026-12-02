'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { shortAddress } from '@/lib/format';
import type { PaymentCatalog } from '@/lib/types';
import styles from './Bank.module.css';

/** The signed-in wallet's real $SLINGER holdings, read from Solana by the API. */
export function WalletFunds({
  catalog,
  token,
  version,
}: {
  catalog: PaymentCatalog;
  token: string;
  /** Changes when a payment settles, so the balance is read again. */
  version: number;
}) {
  const { symbol } = catalog.token;
  // undefined: still reading; null: the network did not answer.
  const [held, setHeld] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    api
      .tokenBalance(token)
      .then(({ balance }) => {
        if (!cancelled) setHeld(balance?.amount ?? null);
      })
      .catch(() => {
        if (!cancelled) setHeld(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, version]);

  return (
    <div className={styles.funds}>
      <div className={styles.fundsAmount}>
        <span className={styles.fine}>In your wallet</span>
        <strong className={styles.number}>
          {held === undefined ? 'Reading…' : held === null ? 'Unavailable' : `${held} ${symbol}`}
        </strong>
      </div>
      <div className={styles.fundsNotes}>
        <span className={styles.note}>
          1 {symbol} = ${catalog.priceUsd.toFixed(2)}
        </span>
        {catalog.mode === 'mock' ? (
          <span className={styles.fine}>
            Purchases are simulated: nothing leaves your wallet
            {catalog.vaultAddress ? `, and nothing is sent to ${shortAddress(catalog.vaultAddress)}` : ''}.
          </span>
        ) : null}
      </div>
    </div>
  );
}
