'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { explorerTxUrl } from '@/lib/config';
import { formatUsd, shortAddress } from '@/lib/format';
import { confirmPayment, errorMessage, signPayment } from '@/lib/slingerPay';
import { isOnChain, type Payment, type PaymentCatalog } from '@/lib/types';
import { SplitList } from './Split';
import styles from './Bank.module.css';

export type PayAction = PaymentCatalog['actions'][number];
type Stage = 'review' | 'signing' | 'confirming' | 'settled';

const ORDER: Stage[] = ['signing', 'confirming', 'settled'];

/**
 * The Module 4 payment flow: sign, verify, settle and split. Shared by every paid action in the app.
 * `context` is shown above the amount; `onSettled` runs once the payment is settled.
 */
export function PayDialog({
  action,
  catalog,
  token,
  onClose,
  refresh,
  onSettled,
  context,
  params,
}: {
  action: PayAction;
  catalog: PaymentCatalog;
  token: string;
  onClose: () => void;
  refresh: () => Promise<void>;
  onSettled?: (payment: Payment) => void;
  context?: React.ReactNode;
  /** What the purchase is for (e.g. the pardon target); checked by the server. */
  params?: Record<string, string>;
}) {
  const wallet = useWallet();
  const { setProfile } = useSession();
  const [stage, setStage] = useState<Stage>('review');
  const [error, setError] = useState<string | null>(null);
  // Kept after a failed confirmation so "try again" reuses the signature instead of charging again.
  const [signed, setSigned] = useState<{ paymentId: string; signature: string } | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const busy = (stage === 'signing' || stage === 'confirming') && !error;
  const onChain = isOnChain(catalog.mode);
  const mainnet = catalog.mode === 'mainnet';

  const pay = async () => {
    setError(null);
    try {
      let current = signed;
      if (!current) {
        setStage('signing');
        const { payment } = await api.createPayment(token, action.id, params);
        const signature = await signPayment(payment, wallet, catalog.token.decimals);
        current = { paymentId: payment.id, signature };
        setSigned(current);
      }
      setStage('confirming');
      // About 90 s on mainnet (finalized blocks), 40 s elsewhere. A slower payment finishes on the next visit.
      const settled = await confirmPayment(token, current.paymentId, current.signature, {
        attempts: mainnet ? 45 : 20,
      });
      setReceipt(settled);
      setStage('settled');
      onSettled?.(settled);
      // The pass lives on the profile: refresh it so every screen sees it at once.
      if (settled.action === 'POSSE_PASS') {
        await api
          .me(token)
          .then(({ profile }) => setProfile(profile))
          .catch(() => undefined);
      }
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const steps: [Stage, string][] = [
    ['signing', onChain ? 'Sign in wallet' : 'Sandbox signature'],
    ['confirming', mainnet ? 'Verify on Solana' : onChain ? 'Verify on devnet' : 'Verify'],
    ['settled', 'Settle and split'],
  ];

  return (
    <Dialog
      open
      onClose={onClose}
      locked={busy}
      eyebrow={mainnet ? 'Payment' : onChain ? 'Devnet payment' : 'Simulated purchase'}
      title={action.label}
      footer={
        stage === 'settled' ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void pay()} loading={busy} loadingLabel="Working">
              {error ? 'Try again' : onChain ? 'Approve in wallet' : 'Pay now'}
            </Button>
          </>
        )
      }
    >
      <div className={styles.stack}>
        {context}
        <p className={styles.payAmount}>
          <strong>{action.amount}</strong>
          <span>
            {catalog.token.symbol} ({formatUsd(action.usdCents)})
          </span>
        </p>

        <ol className={styles.stepper} aria-live="polite">
          {steps.map(([key, label]) => {
            const done = stage === 'settled' || (stage !== 'review' && ORDER.indexOf(key) < ORDER.indexOf(stage));
            const active = key === stage && stage !== 'settled';
            const state = done ? 'done' : active ? (error ? 'failed' : 'active') : 'waiting';
            return (
              <li key={key} data-state={state}>
                {label}
                <span className="visually-hidden">: {state}</span>
              </li>
            );
          })}
        </ol>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
            {signed
              ? mainnet
                ? ' Your payment is saved and will finish on its own; trying again will not charge you twice.'
                : ' Your signature is saved; trying again will not charge you twice.'
              : ''}
          </p>
        ) : null}

        <SplitList split={catalog.split} legs={receipt?.legs ?? action.legs} symbol={catalog.token.symbol} />
        <p className={styles.fine}>
          {onChain
            ? 'The full amount goes to the founder vault'
            : 'Simulated: no tokens leave your wallet. In the live game the full amount goes to the studio treasury'}
          {catalog.vaultAddress ? ` (${shortAddress(catalog.vaultAddress)})` : ''}. The split is recorded, not executed
          on-chain.
        </p>

        {receipt?.txSignature ? (
          <p className={styles.signature}>
            {isOnChain(receipt.mode) ? (
              <a href={explorerTxUrl(receipt.txSignature, receipt.mode)} target="_blank" rel="noreferrer">
                View on Solana Explorer
              </a>
            ) : (
              <>Signature: {receipt.txSignature}</>
            )}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
