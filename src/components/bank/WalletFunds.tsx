'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { fetchTokenBalance } from '@/lib/slingerPay';
import type { PaymentCatalog } from '@/lib/types';
import styles from './Bank.module.css';

/** The signed-in wallet's test $SLINGER on devnet, with the faucet while demo tools are on. */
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
  const owner = useSession().profile?.walletAddress;
  const toast = useToast();
  const { mint, decimals, symbol } = catalog.token;
  // undefined: still reading; null: the network did not answer.
  const [held, setHeld] = useState<string | null | undefined>(undefined);
  const [sending, setSending] = useState(false);

  const read = useCallback(
    () => (owner && mint ? fetchTokenBalance(owner, mint, decimals).catch(() => null) : Promise.resolve(null)),
    [owner, mint, decimals],
  );

  useEffect(() => {
    let cancelled = false;
    void read().then((next) => {
      if (!cancelled) setHeld(next);
    });
    return () => {
      cancelled = true;
    };
  }, [read, version]);

  const faucet = async () => {
    setSending(true);
    try {
      const sent = await api.demoFaucet(token);
      toast.show({
        tone: 'success',
        title: 'Test funds sent',
        message: `${sent.slinger} test ${symbol} and ${sent.lamports / 1e9} devnet SOL.`,
      });
      setHeld(await read());
    } catch (err) {
      toast.show({ tone: 'error', title: 'No test funds sent', message: (err as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={styles.funds}>
      <div className={styles.fundsAmount}>
        <span className={styles.fine}>In your wallet</span>
        <strong className={styles.number}>
          {held === undefined ? 'Reading…' : held === null ? 'Unavailable' : `${held} ${symbol}`}
        </strong>
      </div>
      <span className={styles.note}>
        1 {symbol} = ${catalog.priceUsd.toFixed(2)}
      </span>
      {catalog.demoTools ? (
        <Button variant="secondary" onClick={() => void faucet()} loading={sending} loadingLabel="Sending">
          Get test funds
        </Button>
      ) : null}
    </div>
  );
}
