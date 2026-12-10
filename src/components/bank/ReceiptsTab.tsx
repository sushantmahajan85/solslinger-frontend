'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { StatePanel } from '@/components/ui/Status';
import { ApiError, api } from '@/lib/api';
import { explorerTxUrl } from '@/lib/config';
import { formatDateTime, formatUnits, formatUsd } from '@/lib/format';
import { errorMessage } from '@/lib/slingerPay';
import { isOnChain } from '@/lib/types';
import { SPLIT_COLORS, SplitList } from './Split';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

export function ReceiptsTab({
  data,
  token,
  refresh,
}: {
  data: BankData;
  token: string;
  refresh: () => Promise<void>;
}) {
  const { catalog } = data;
  const { symbol, decimals } = catalog.token;
  // Real and simulated receipts are never listed together.
  const [kind, setKind] = useState<'live' | 'sandbox'>('live');
  const payments = kind === 'live' ? data.payments : data.sandboxPayments;
  const showSegments = Boolean(catalog.sandbox) || data.sandboxPayments.length > 0;
  // The newest receipt starts open; an empty string means all closed.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ?? payments[0]?.id;

  // Duplicate-payment check on the newest sandbox receipt.
  const [checking, setChecking] = useState<'same' | 'new' | null>(null);
  const [check, setCheck] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const lastSandbox = data.sandboxPayments[0] ?? null;

  // Submits a signature that was already used. The server must refuse it and credit nothing twice. This calls
  // the API directly: the normal confirm helper treats a repeat on the same payment as success.
  const replay = async (target: 'same' | 'new') => {
    if (!lastSandbox?.txSignature) return;
    setChecking(target);
    setCheck(null);
    const before = data.sandboxPayments.length;
    try {
      const paymentId =
        target === 'same'
          ? lastSandbox.id
          : (await api.createPayment(token, lastSandbox.action, undefined, { sandbox: true })).payment.id;
      await api.confirmPayment(token, paymentId, lastSandbox.txSignature);
      setCheck({ tone: 'error', text: 'The server accepted a signature that was already used. That should not happen.' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_SIGNATURE') {
        setCheck({ tone: 'ok', text: `Refused (${err.code}): ${err.message} Sandbox receipts: ${before}, unchanged.` });
      } else {
        setCheck({ tone: 'error', text: errorMessage(err) });
      }
    } finally {
      setChecking(null);
      await refresh();
    }
  };

  const duplicateCheck =
    kind === 'sandbox' && lastSandbox ? (
      <section className={styles.card} aria-labelledby="dup-heading">
        <div className={styles.cardHead}>
          <h2 id="dup-heading" className={styles.cardTitle}>
            Duplicate payment check
          </h2>
          <span className={styles.fine}>Latest sandbox payment: {lastSandbox.label}</span>
        </div>
        <p className={styles.note}>
          Submit its signature a second time. The server must refuse it and credit nothing twice.
        </p>
        <div className={styles.replayRow}>
          <Button variant="secondary" loading={checking === 'same'} loadingLabel="Checking" onClick={() => void replay('same')}>
            Replay last signature
          </Button>
          <Button variant="secondary" loading={checking === 'new'} loadingLabel="Checking" onClick={() => void replay('new')}>
            Use it on a new payment
          </Button>
        </div>
        {check ? (
          <p className={check.tone === 'ok' ? styles.replayOk : styles.replayBad} role="status">
            {check.text}
          </p>
        ) : null}
      </section>
    ) : null;

  const segments = showSegments ? (
    <div role="tablist" aria-label="Receipt type" className={styles.segments}>
      {(
        [
          ['live', 'Live', data.payments.length],
          ['sandbox', 'Sandbox', data.sandboxPayments.length],
        ] as const
      ).map(([id, label, count]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={kind === id}
          onClick={() => {
            setKind(id);
            setOpenId(null);
          }}
        >
          {label}
          <span className={styles.tabCount}>{count}</span>
        </button>
      ))}
    </div>
  ) : null;

  if (!payments.length) {
    return (
      <>
        {segments}
        <StatePanel
          title={kind === 'live' ? 'No receipts yet' : 'No sandbox receipts yet'}
          message={
            kind === 'live'
              ? 'Buy something at the counter to see how it is split.'
              : 'Turn on Sandbox mode and simulate a payment at the Counter.'
          }
        />
      </>
    );
  }

  // Base units are summed as integers so the totals are exact.
  const totals = catalog.split.map(({ leg, label }) => ({
    leg,
    label,
    amount: formatUnits(
      payments.reduce(
        (sum, payment) => sum + BigInt(payment.legs.find((l) => l.leg === leg)?.amountBase ?? 0),
        BigInt(0),
      ),
      decimals,
    ),
  }));

  return (
    <>
      {segments}
      {duplicateCheck}
      <h2 className={styles.fine}>
        Totals in {symbol} across {payments.length} {payments.length === 1 ? 'payment' : 'payments'}
        {kind === 'sandbox' ? ' (sandbox: nothing real moved)' : ''}
      </h2>
      <ul className={styles.totals}>
        {totals.map((total) => (
          <li key={total.leg}>
            <span className={styles.totalMark} style={{ background: SPLIT_COLORS[total.leg] }} aria-hidden="true" />
            <strong className={styles.number}>{total.amount}</strong>
            <span>{total.label}</span>
          </li>
        ))}
      </ul>

      {payments.map((payment) => {
        const expanded = open === payment.id;
        return (
          <article key={payment.id} className={styles.receipt}>
            <button
              type="button"
              className={styles.receiptHead}
              aria-expanded={expanded}
              onClick={() => setOpenId(expanded ? '' : payment.id)}
            >
              <span className={styles.receiptTitle}>
                <strong>{payment.label}</strong>
                <span className={styles.fine}>
                  {payment.settledAt ? formatDateTime(payment.settledAt) : null} · {formatUsd(payment.usdCents)} ·{' '}
                  {payment.mode === 'mock' ? 'Sandbox' : payment.mode}
                </span>
              </span>
              <strong className={styles.number}>
                {payment.amount} {symbol}
              </strong>
              <span className={styles.settled}>Settled</span>
              <span className={styles.accent}>{expanded ? 'Hide split' : 'Show split'}</span>
            </button>
            {expanded ? (
              <div className={styles.receiptBody}>
                <SplitList split={catalog.split} legs={payment.legs} symbol={symbol} />
                {payment.txSignature ? (
                  <p className={styles.signature}>
                    {isOnChain(payment.mode) ? (
                      <a href={explorerTxUrl(payment.txSignature, payment.mode)} target="_blank" rel="noreferrer">
                        View on Solana Explorer
                      </a>
                    ) : (
                      <>Signature: {payment.txSignature}</>
                    )}
                  </p>
                ) : null}
              </div>
            ) : null}
          </article>
        );
      })}
    </>
  );
}
