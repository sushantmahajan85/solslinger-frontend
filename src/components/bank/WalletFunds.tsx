'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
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
  const toast = useToast();
  // Devnet test mode only (API started with DEVNET=true): a faucet for test $SLINGER and fee SOL.
  const faucet = catalog.mode === 'devnet' && catalog.demoTools;
  const [funding, setFunding] = useState(false);
  const [topUps, setTopUps] = useState(0);

  const fund = async () => {
    setFunding(true);
    try {
      const sent = await api.demoFaucet(token);
      toast.show({
        tone: 'success',
        title: 'Test funds sent',
        message: `${sent.slinger} test ${symbol}${sent.lamports ? ' and devnet SOL for fees' : ''}.`,
      });
      setTopUps((n) => n + 1);
    } catch (err) {
      toast.show({ tone: 'error', title: 'Faucet', message: (err as Error).message });
    } finally {
      setFunding(false);
    }
  };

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
  }, [token, version, topUps]);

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
        {faucet ? (
          <Button variant="secondary" onClick={() => void fund()} loading={funding} loadingLabel="Sending">
            Get test {symbol} (devnet)
          </Button>
        ) : null}
      </div>
    </div>
  );
}
