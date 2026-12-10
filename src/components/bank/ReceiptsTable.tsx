'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon, ExternalIcon } from '@/components/ui/Icons';
import { explorerAddressUrl, explorerTxUrl } from '@/lib/config';
import { formatDateTime, formatUnits, formatUsd, shortAddress } from '@/lib/format';
import { isOnChain, type Payment, type PaymentCatalog, type SplitLegId } from '@/lib/types';
import { SPLIT_COLORS } from './Split';
import styles from './Bank.module.css';

// Short column heads; the full destination is in each head's tooltip.
const LEG_HEAD: Record<SplitLegId, string> = {
  BURN: 'Burn',
  USDY: 'USDY',
  PAXG: 'PAXG',
  SOL: 'SOL',
  REWARD_POOL: 'Reward pool',
};

const NETWORK: Record<Payment['mode'], string> = {
  mainnet: 'Mainnet',
  devnet: 'Devnet',
  mock: 'Sandbox',
};

/** A shortened value with a copy button; the full value is in the tooltip. */
function Copyable({ value, label, href }: { value: string; label: string; href?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <span className={styles.copyCell}>
      <span className={styles.mono} title={value}>
        {shortAddress(value, 6)}
      </span>
      <button
        type="button"
        className={styles.copyButton}
        aria-label={`Copy ${label}`}
        title={copied ? 'Copied' : `Copy ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true), () => undefined);
        }}
      >
        {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
      </button>
      {href ? (
        <a className={styles.copyButton} href={href} target="_blank" rel="noreferrer" aria-label={`Open ${label} on Solana Explorer`} title="Open on Solana Explorer">
          <ExternalIcon size={12} />
        </a>
      ) : null}
      <span className="visually-hidden" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </span>
  );
}

const Empty = () => <span className={styles.dim}>—</span>;

/** Every field the Bank keeps for a receipt, one payment per row. Scrolls sideways; on wider screens the item column stays put. */
export function ReceiptsTable({ payments, catalog }: { payments: Payment[]; catalog: PaymentCatalog }) {
  const { symbol, decimals } = catalog.token;
  const legs = catalog.split;
  // Base units are summed as integers so the totals are exact.
  const sumBase = (pick: (payment: Payment) => string | undefined) =>
    formatUnits(
      payments.reduce((sum, payment) => sum + BigInt(pick(payment) ?? 0), BigInt(0)),
      decimals,
    );

  return (
    <>
      <p className={`${styles.fine} ${styles.swipeHint}`}>Swipe sideways to see every column.</p>
      <div className={`${styles.tableCard} ${styles.receiptTableCard}`}>
        <table className={styles.receiptTable}>
          <caption className="visually-hidden">Receipts, one payment per row</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Settled</th>
              <th scope="col" className={styles.right}>
                Amount ({symbol})
              </th>
              <th scope="col" className={styles.right}>
                USD
              </th>
              <th scope="col" className={styles.right}>
                Rate
              </th>
              <th scope="col">Network</th>
              <th scope="col">Status</th>
              {legs.map((leg) => (
                <th key={leg.leg} scope="col" className={styles.right} title={`${leg.bps / 100}% ${leg.label}`}>
                  <span className={styles.legHead}>
                    <span className={styles.totalMark} style={{ background: SPLIT_COLORS[leg.leg] }} aria-hidden="true" />
                    {LEG_HEAD[leg.leg]} <span className={styles.dim}>{leg.bps / 100}%</span>
                  </span>
                </th>
              ))}
              <th scope="col">Transaction</th>
              <th scope="col">Payer wallet</th>
              <th scope="col">Vault</th>
              <th scope="col">Token mint</th>
              <th scope="col" className={styles.right}>
                Slot
              </th>
              <th scope="col">Block time</th>
              <th scope="col">Quoted</th>
              <th scope="col">Memo</th>
              <th scope="col">Payment ID</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((payment) => {
              const onChain = isOnChain(payment.mode);
              return (
                <tr key={payment.id}>
                  <th scope="row">{payment.label}</th>
                  <td>{payment.settledAt ? formatDateTime(payment.settledAt) : <Empty />}</td>
                  <td className={`${styles.right} ${styles.number} ${styles.strong}`}>{payment.amount}</td>
                  <td className={`${styles.right} ${styles.number}`}>{formatUsd(payment.usdCents)}</td>
                  <td className={`${styles.right} ${styles.number}`}>${payment.priceUsd.toFixed(2)}</td>
                  <td>{NETWORK[payment.mode]}</td>
                  <td>
                    <span className={styles.statusTag} data-status={payment.status}>
                      {payment.status === 'SETTLED' ? 'Settled' : 'Pending'}
                    </span>
                  </td>
                  {legs.map((leg) => (
                    <td key={leg.leg} className={`${styles.right} ${styles.number}`}>
                      {payment.legs.find((l) => l.leg === leg.leg)?.amount ?? <Empty />}
                    </td>
                  ))}
                  <td>
                    {payment.txSignature ? (
                      <span className={styles.txCell}>
                        <Copyable value={payment.txSignature} label="transaction signature" href={explorerTxUrl(payment.txSignature)} />
                        {onChain ? null : <span className={styles.dim}>mock</span>}
                      </span>
                    ) : (
                      <Empty />
                    )}
                  </td>
                  <td>
                    {payment.payerAddress ? (
                      <Copyable
                        value={payment.payerAddress}
                        label="payer wallet"
                        href={onChain ? explorerAddressUrl(payment.payerAddress) : undefined}
                      />
                    ) : (
                      <Empty />
                    )}
                  </td>
                  <td>
                    <Copyable value={payment.vaultAddress} label="vault address" href={onChain ? explorerAddressUrl(payment.vaultAddress) : undefined} />
                  </td>
                  <td>
                    {payment.mintAddress ? (
                      <Copyable value={payment.mintAddress} label="token mint" href={onChain ? explorerAddressUrl(payment.mintAddress) : undefined} />
                    ) : (
                      <Empty />
                    )}
                  </td>
                  <td className={`${styles.right} ${styles.number}`}>
                    {payment.confirmedSlot ? Number(payment.confirmedSlot).toLocaleString('en-US') : <Empty />}
                  </td>
                  <td>{payment.blockTime ? formatDateTime(payment.blockTime) : <Empty />}</td>
                  <td>{formatDateTime(payment.createdAt)}</td>
                  <td>
                    <Copyable value={payment.memo} label="memo" />
                  </td>
                  <td>
                    <Copyable value={payment.id} label="payment ID" />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td>
                {payments.length} {payments.length === 1 ? 'payment' : 'payments'}
              </td>
              <td className={`${styles.right} ${styles.number}`}>{sumBase((p) => p.amountBase)}</td>
              <td className={`${styles.right} ${styles.number}`}>
                {formatUsd(payments.reduce((sum, p) => sum + p.usdCents, 0))}
              </td>
              <td colSpan={3} />
              {legs.map((leg) => (
                <td key={leg.leg} className={`${styles.right} ${styles.number}`}>
                  {sumBase((p) => p.legs.find((l) => l.leg === leg.leg)?.amountBase)}
                </td>
              ))}
              <td colSpan={9} />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
