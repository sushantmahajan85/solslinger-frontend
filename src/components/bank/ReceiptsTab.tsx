'use client';

import { useState } from 'react';
import { CardsIcon, TableIcon } from '@/components/ui/Icons';
import { StatePanel } from '@/components/ui/Status';
import { explorerTxUrl } from '@/lib/config';
import { formatDateTime, formatUnits, formatUsd } from '@/lib/format';
import { isOnChain } from '@/lib/types';
import { ReceiptsTable } from './ReceiptsTable';
import { SPLIT_COLORS, SplitList } from './Split';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

const VIEW_KEY = 'solslinger.receipts-view';
type View = 'cards' | 'table';

export function ReceiptsTab({ data }: { data: BankData }) {
  const { catalog } = data;
  const { symbol, decimals } = catalog.token;
  // Real and simulated receipts are never listed together.
  const [kind, setKind] = useState<'live' | 'sandbox'>('live');
  const payments = kind === 'live' ? data.payments : data.sandboxPayments;
  const showSegments = Boolean(catalog.sandbox) || data.sandboxPayments.length > 0;
  // The newest receipt starts open; an empty string means all closed.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ?? payments[0]?.id;
  // Cards or one table row per payment, remembered on this device. The Bank renders only in the browser.
  const [view, setView] = useState<View>(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const chooseView = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Not remembered; the cards show again next visit.
    }
  };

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

  const viewSwitch = (
    <div role="group" aria-label="Receipt view" className={styles.segments}>
      {(
        [
          ['cards', 'Cards', CardsIcon],
          ['table', 'Table', TableIcon],
        ] as const
      ).map(([id, label, Icon]) => (
        <button key={id} type="button" aria-pressed={view === id} onClick={() => chooseView(id)}>
          <Icon size={15} />
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className={styles.receiptsBar}>
        {segments}
        {viewSwitch}
      </div>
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

      {view === 'table' ? <ReceiptsTable payments={payments} catalog={catalog} /> : null}

      {view === 'cards' && payments.map((payment) => {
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
                      <>
                        Tx hash (mock): {payment.txSignature}
                        <br />
                        <a href={explorerTxUrl(payment.txSignature, payment.mode)} target="_blank" rel="noreferrer">
                          View on Solana Explorer (mock)
                        </a>
                      </>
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
