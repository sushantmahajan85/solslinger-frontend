'use client';

import { useState } from 'react';
import { StatePanel } from '@/components/ui/Status';
import { explorerTxUrl } from '@/lib/config';
import { formatDateTime, formatUnits, formatUsd } from '@/lib/format';
import { isOnChain } from '@/lib/types';
import { SPLIT_COLORS, SplitList } from './Split';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

export function ReceiptsTab({ data }: { data: BankData }) {
  const { payments, catalog } = data;
  const { symbol, decimals } = catalog.token;
  // The newest receipt starts open; an empty string means all closed.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ?? payments[0]?.id;

  if (!payments.length) {
    return <StatePanel title="No receipts yet" message="Buy something at the counter to see how it is split." />;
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
      <h2 className={styles.fine}>
        Totals in {symbol} across {payments.length} {payments.length === 1 ? 'payment' : 'payments'} (simulated)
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
                  {payment.mode}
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
