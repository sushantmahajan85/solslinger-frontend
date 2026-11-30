'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { StatePanel } from '@/components/ui/Status';
import { api } from '@/lib/api';
import { explorerTxUrl } from '@/lib/config';
import { formatUsd, shortAddress } from '@/lib/format';
import { confirmPayment, errorMessage, signPayment } from '@/lib/slingerPay';
import type { PaidActionId, Payment, PaymentCatalog } from '@/lib/types';
import { SplitBar, SplitList } from './Split';
import type { BankData } from './useBankData';
import { WalletFunds } from './WalletFunds';
import styles from './Bank.module.css';

type Action = PaymentCatalog['actions'][number];
type Stage = 'review' | 'signing' | 'confirming' | 'settled';

const ORDER: Stage[] = ['signing', 'confirming', 'settled'];

const BLURBS: Record<PaidActionId, string> = {
  POSSE_PASS: 'One-time membership. Its perks arrive with a later module.',
  SYNDICATE_PARDON: 'Switch faction. The switch arrives with a later module.',
  DRINK: 'Invite an outlaw to the bar. Private rooms arrive with a later module.',
  MEGAPHONE_PIN: 'Pin a golden message. The live lounge arrives with a later module.',
};

function PayDialog({
  action,
  catalog,
  token,
  onClose,
  refresh,
}: {
  action: Action;
  catalog: PaymentCatalog;
  token: string;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const wallet = useWallet();
  const [stage, setStage] = useState<Stage>('review');
  const [error, setError] = useState<string | null>(null);
  // Kept after a failed confirmation so "try again" reuses the signature instead of charging again.
  const [signed, setSigned] = useState<{ paymentId: string; signature: string } | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const busy = (stage === 'signing' || stage === 'confirming') && !error;
  const devnet = catalog.mode === 'devnet';

  const pay = async () => {
    setError(null);
    try {
      let current = signed;
      if (!current) {
        setStage('signing');
        const { payment } = await api.createPayment(token, action.id);
        const signature = await signPayment(payment, wallet, catalog.token.decimals);
        current = { paymentId: payment.id, signature };
        setSigned(current);
      }
      setStage('confirming');
      setReceipt(await confirmPayment(token, current.paymentId, current.signature));
      setStage('settled');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const steps: [Stage, string][] = [
    ['signing', devnet ? 'Sign in wallet' : 'Sandbox signature'],
    ['confirming', devnet ? 'Verify on devnet' : 'Verify'],
    ['settled', 'Settle and split'],
  ];

  return (
    <Dialog
      open
      onClose={onClose}
      locked={busy}
      eyebrow={devnet ? 'Devnet payment' : 'Sandbox payment'}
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
              {error ? 'Try again' : devnet ? 'Approve in wallet' : 'Pay now'}
            </Button>
          </>
        )
      }
    >
      <div className={styles.stack}>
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
            {signed ? ' Your signature is saved; trying again will not charge you twice.' : ''}
          </p>
        ) : null}

        <SplitList split={catalog.split} legs={receipt?.legs ?? action.legs} symbol={catalog.token.symbol} />
        <p className={styles.fine}>
          The full amount goes to the founder vault
          {catalog.vaultAddress ? ` (${shortAddress(catalog.vaultAddress)})` : ''}. The split is recorded, not executed
          on-chain.
        </p>

        {receipt?.txSignature ? (
          <p className={styles.signature}>
            {receipt.mode === 'devnet' ? (
              <a href={explorerTxUrl(receipt.txSignature)} target="_blank" rel="noreferrer">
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

export function CounterTab({ data, token, refresh }: { data: BankData; token: string; refresh: () => Promise<void> }) {
  const { catalog } = data;
  const [selected, setSelected] = useState<Action | null>(null);

  if (!catalog.mode) {
    return <StatePanel title="The counter is closed" message="Paid actions are not switched on yet." />;
  }

  return (
    <>
      {catalog.mode === 'devnet' ? (
        <WalletFunds catalog={catalog} token={token} version={data.payments.length} />
      ) : (
        <p className={styles.banner}>
          Sandbox mode: signatures are simulated and no tokens move. 1 {catalog.token.symbol} = $
          {catalog.priceUsd.toFixed(2)}.
        </p>
      )}

      <div className={styles.products}>
        {catalog.actions.map((action) => (
          <article
            key={action.id}
            className={`${styles.card} ${styles.product} ${action.id === 'POSSE_PASS' ? styles.featured : ''}`}
          >
            {action.id === 'POSSE_PASS' ? <span className={styles.featuredTag}>Featured</span> : null}
            <div className={styles.cardHead}>
              <h2 className={styles.productName}>{action.label}</h2>
              <span className={styles.usd}>{formatUsd(action.usdCents)}</span>
            </div>
            <p className={styles.blurb}>{BLURBS[action.id]}</p>
            <div className={styles.buyRow}>
              <strong className={styles.number}>
                {action.amount} {catalog.token.symbol}
              </strong>
              <Button onClick={() => setSelected(action)} aria-label={`Buy ${action.label}`}>
                Buy
              </Button>
            </div>
          </article>
        ))}
      </div>

      <section className={styles.card} aria-labelledby="split-heading">
        <div className={styles.cardHead}>
          <h2 id="split-heading" className={styles.cardTitle}>
            Where every payment goes
          </h2>
          <span className={styles.fine}>Burn and swaps are simulated</span>
        </div>
        <SplitBar split={catalog.split} />
      </section>

      {selected ? (
        <PayDialog
          key={selected.id}
          action={selected}
          catalog={catalog}
          token={token}
          refresh={refresh}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
