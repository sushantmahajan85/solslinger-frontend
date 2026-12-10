'use client';

import { useState } from 'react';
import { Checkout } from '@/components/payment/Checkout';
import { Button } from '@/components/ui/Button';
import { BadgeIcon, FlagIcon, GlassIcon, MegaphoneIcon } from '@/components/ui/Icons';
import { StatePanel } from '@/components/ui/Status';
import { ApiError, api } from '@/lib/api';
import { formatUsd } from '@/lib/format';
import { errorMessage } from '@/lib/slingerPay';
import type { PaidActionId, Payment, PaymentCatalog } from '@/lib/types';
import { SplitBar } from './Split';
import type { BankData } from './useBankData';
import { WalletFunds } from './WalletFunds';
import styles from './Bank.module.css';

type Action = PaymentCatalog['actions'][number];

const BLURBS: Record<PaidActionId, string> = {
  POSSE_PASS: 'Soulbound membership. Its perks unlock as the modules ship.',
  SYNDICATE_PARDON: 'Switch faction and avatar. The switch unlocks with its module.',
  DRINK: 'Invite an outlaw to the bar. Private rooms unlock with their module.',
  MEGAPHONE_PIN: 'Pin a golden message in the lounge. It unlocks with its module.',
};

/** What lies inside each deposit box. */
const CONTENTS: Record<PaidActionId, React.ReactNode> = {
  POSSE_PASS: <BadgeIcon />,
  SYNDICATE_PARDON: <FlagIcon />,
  DRINK: <GlassIcon />,
  MEGAPHONE_PIN: <MegaphoneIcon />,
};

type Check = { tone: 'ok' | 'error'; text: string };

/**
 * The four paid items, each in its own deposit box. Real purchases are made from the lobby counter; here every
 * box simulates the payment (sandbox mode), so a wallet with no tokens can test all four tiers.
 */
export function CounterTab({
  data,
  token,
  sandbox,
  refresh,
}: {
  data: BankData;
  token: string;
  sandbox: boolean;
  refresh: () => Promise<void>;
}) {
  const { catalog, sandboxPayments } = data;
  const [selected, setSelected] = useState<Action | null>(null);
  // The last payment settled in the sandbox, for the duplicate-payment checks below.
  const [last, setLast] = useState<Payment | null>(null);
  const [checking, setChecking] = useState<'same' | 'new' | null>(null);
  const [check, setCheck] = useState<Check | null>(null);

  if (!catalog.mode) {
    return <StatePanel title="The counter is closed" message="Paid actions are not switched on yet." />;
  }

  // Submits a signature that was already used. The server must refuse it, and nothing may be credited twice.
  // This calls the API directly: the normal confirm helper treats a repeat on the same payment as success.
  const replay = async (target: 'same' | 'new') => {
    if (!last?.txSignature) return;
    setChecking(target);
    setCheck(null);
    const before = sandboxPayments.length;
    try {
      const paymentId =
        target === 'same' ? last.id : (await api.createPayment(token, last.action, undefined, { sandbox: true })).payment.id;
      await api.confirmPayment(token, paymentId, last.txSignature);
      setCheck({ tone: 'error', text: 'The server accepted a signature that was already used. That should not happen.' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_SIGNATURE') {
        setCheck({ tone: 'ok', text: `Refused (${err.code}): ${err.message} Sandbox receipts so far: ${before}.` });
      } else {
        setCheck({ tone: 'error', text: errorMessage(err) });
      }
    } finally {
      setChecking(null);
      await refresh();
    }
  };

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

      <div className={styles.products}>
        {catalog.actions.map((action, index) => (
          <article key={action.id} className={`${styles.box} ${action.id === 'POSSE_PASS' ? styles.featured : ''}`}>
            {action.id === 'POSSE_PASS' ? <span className={styles.featuredTag}>Featured</span> : null}
            <div className={styles.boxFront} aria-hidden="true">
              <span className={styles.inside}>{CONTENTS[action.id]}</span>
              <span className={styles.hatch}>
                <span className={styles.plateNo}>No. {index + 1}</span>
                <span className={styles.keyhole} />
              </span>
            </div>
            <div className={styles.boxBody}>
              <div className={styles.cardHead}>
                <h2 className={styles.productName}>{action.label}</h2>
                <span className={styles.usd}>{formatUsd(action.usdCents)}</span>
              </div>
              <p className={styles.blurb}>{BLURBS[action.id]}</p>
              <div className={styles.buyRow}>
                <strong className={styles.number}>
                  {action.amount} {catalog.token.symbol}
                </strong>
                <Button
                  variant="secondary"
                  disabled={!sandbox || !catalog.sandbox}
                  onClick={() => setSelected(action)}
                  aria-label={`Simulate ${catalog.token.symbol} payment for ${action.label} (sandbox)`}
                >
                  Simulate
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!catalog.sandbox ? (
        <p className={styles.fine}>Simulated payments are not available on this server.</p>
      ) : !sandbox ? (
        <p className={styles.fine}>Turn on Sandbox mode (top right) to simulate a {catalog.token.symbol} payment.</p>
      ) : (
        <p className={styles.fine}>
          Sandbox payments move no tokens and unlock nothing. Their receipts are kept apart from your real ones.
        </p>
      )}

      {sandbox && catalog.sandbox ? (
        <section className={styles.card} aria-labelledby="dup-heading">
          <div className={styles.cardHead}>
            <h2 id="dup-heading" className={styles.cardTitle}>
              Duplicate payment check
            </h2>
            <span className={styles.fine}>
              {last ? `Last sandbox payment: ${last.label}` : 'Simulate a payment first'}
            </span>
          </div>
          <p className={styles.note}>
            Submit the signature of a settled sandbox payment a second time. The server must refuse it and credit nothing
            twice.
          </p>
          <div className={styles.replayRow}>
            <Button
              variant="secondary"
              disabled={!last}
              loading={checking === 'same'}
              loadingLabel="Checking"
              onClick={() => void replay('same')}
            >
              Replay last signature
            </Button>
            <Button
              variant="secondary"
              disabled={!last}
              loading={checking === 'new'}
              loadingLabel="Checking"
              onClick={() => void replay('new')}
            >
              Use it on a new payment
            </Button>
          </div>
          {check ? (
            <p className={check.tone === 'ok' ? styles.replayOk : styles.replayBad} role="status">
              {check.text}
            </p>
          ) : null}
        </section>
      ) : null}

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

      {selected ? (
        <Checkout
          key={selected.id}
          sandbox
          action={selected}
          catalog={catalog}
          token={token}
          description={BLURBS[selected.id]}
          onClose={() => setSelected(null)}
          refresh={refresh}
          onSettled={(payment) => {
            setLast(payment);
            setCheck(null);
          }}
        />
      ) : null}
    </>
  );
}
