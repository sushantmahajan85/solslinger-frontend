'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ChevronDownIcon } from '@/components/ui/Icons';
import { StatusIndicator } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { ApiError, api } from '@/lib/api';
import { formatCredits, formatDateTime } from '@/lib/format';
import { confirmPayment, errorMessage, signPayment } from '@/lib/slingerPay';
import type { AuditEntry, DemoCounts } from '@/lib/types';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

const PARALLEL = 10;

type TestId = 'claim' | 'settle' | 'replay' | 'atomic';

interface Outcome {
  passed: boolean;
  lines: string[];
}

const COUNT_LABELS: [keyof DemoCounts, string][] = [
  ['balance', 'BC balance'],
  ['ledgerEntries', 'Ledger rows'],
  ['settledPayments', 'Settled payments'],
  ['splitLegs', 'Split legs'],
  ['auditRows', 'Audit rows'],
];

const describeCounts = (label: string, c: DemoCounts) =>
  `${label}: ${c.settledPayments} settled payments, ${c.splitLegs} split legs, ${c.auditRows} audit rows, ` +
  `${formatCredits(c.balance)} BC`;

/** Fires the same request several times at once and tallies the server's answers. */
async function race(work: () => Promise<unknown>) {
  const results = await Promise.allSettled(Array.from({ length: PARALLEL }, work));
  const codes = new Map<string, number>();
  for (const result of results) {
    if (result.status === 'rejected') {
      const code = result.reason instanceof ApiError ? result.reason.code : 'UNKNOWN';
      codes.set(code, (codes.get(code) ?? 0) + 1);
    }
  }
  return {
    accepted: results.filter((r) => r.status === 'fulfilled').length,
    rejected: Array.from(codes, ([code, count]) => `${count} rejected: ${code}`),
  };
}

/** Resolves with the error code a call was refused with, or null if it was accepted. */
const refusal = (call: Promise<unknown>) =>
  call.then(
    () => null,
    (err: unknown) => (err instanceof ApiError ? err.code : 'UNKNOWN'),
  );

export function ProofTab({ data, token, refresh }: { data: BankData; token: string; refresh: () => Promise<void> }) {
  const wallet = useWallet();
  const toast = useToast();
  const { catalog, payments, summary } = data;
  const [busy, setBusy] = useState<TestId | 'day' | null>(null);
  const [results, setResults] = useState<Partial<Record<TestId, Outcome>>>({});
  // Result details start open after every run; each can then be folded away.
  const [collapsed, setCollapsed] = useState<Partial<Record<TestId, boolean>>>({});
  const [counts, setCounts] = useState<DemoCounts | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  // A signed payment whose settlement was deliberately broken, waiting to be retried.
  const [broken, setBroken] = useState<{ paymentId: string; signature: string } | null>(null);

  const reload = useCallback(async () => {
    const [nextCounts, { entries }] = await Promise.all([api.demoCounts(token), api.audit(token)]);
    setCounts(nextCounts);
    setAudit(entries);
  }, [token]);

  useEffect(() => {
    // A failed first load is retried by the next action's reload.
    Promise.all([api.demoCounts(token), api.audit(token)])
      .then(([nextCounts, { entries }]) => {
        setCounts(nextCounts);
        setAudit(entries);
      })
      .catch(() => undefined);
  }, [token]);

  const finish = async () => {
    await Promise.all([refresh(), reload()]).catch(() => undefined);
    setBusy(null);
  };

  const run = async (id: TestId, work: () => Promise<Outcome>) => {
    setBusy(id);
    const outcome = await work().catch((err: unknown) => ({ passed: false, lines: [errorMessage(err)] }));
    setResults((current) => ({ ...current, [id]: outcome }));
    setCollapsed((current) => ({ ...current, [id]: false }));
    await finish();
  };

  const nextDay = async () => {
    setBusy('day');
    try {
      const { day } = await api.demoNextDay(token);
      toast.show({ tone: 'success', title: `This wallet is now on ${day}`, message: 'Other players are unaffected.' });
    } catch (err) {
      toast.show({ tone: 'error', title: 'Could not move the day', message: errorMessage(err) });
    }
    await finish();
  };

  const newSignedPayment = async () => {
    const { payment } = await api.createPayment(token, 'MEGAPHONE_PIN');
    const signature = await signPayment(payment, wallet, catalog.token.decimals);
    return { paymentId: payment.id, signature };
  };

  const claimRace = () =>
    run('claim', async () => {
      const claimable = summary.drop.claimable;
      const before = await api.demoCounts(token);
      const { accepted, rejected } = await race(() => api.claimDailyDrop(token));
      const after = await api.demoCounts(token);
      const expected = claimable ? 1 : 0;
      return {
        passed: accepted === expected && after.ledgerEntries - before.ledgerEntries === expected,
        lines: [
          `${accepted} accepted (expected ${expected})`,
          ...rejected,
          `Balance ${formatCredits(before.balance)} → ${formatCredits(after.balance)} BC`,
        ],
      };
    });

  const settleRace = () =>
    run('settle', async () => {
      const { paymentId, signature } = await newSignedPayment();
      const before = await api.demoCounts(token);
      // Give the chain a moment, so every request reaches the settlement step.
      if (catalog.mode === 'devnet') await new Promise((resolve) => setTimeout(resolve, 5000));
      const { accepted, rejected } = await race(() => api.confirmPayment(token, paymentId, signature));
      // If the chain was still catching up, finish the payment normally.
      if (accepted === 0) await confirmPayment(token, paymentId, signature);
      const after = await api.demoCounts(token);
      return {
        passed: accepted === 1 && after.splitLegs - before.splitLegs === 5,
        lines: [
          `${accepted} accepted (expected 1)`,
          ...rejected,
          `${after.settledPayments - before.settledPayments} payment settled, ${after.splitLegs - before.splitLegs} split legs written`,
        ],
      };
    });

  const replay = () =>
    run('replay', async () => {
      const old = payments.find((p) => p.txSignature);
      if (!old?.txSignature) return { passed: false, lines: ['Complete one purchase first.'] };
      const before = await api.demoCounts(token);
      const same = await refusal(api.confirmPayment(token, old.id, old.txSignature));
      const { payment } = await api.createPayment(token, old.action);
      const other = await refusal(api.confirmPayment(token, payment.id, old.txSignature));
      const after = await api.demoCounts(token);
      return {
        passed:
          same === 'DUPLICATE_SIGNATURE' &&
          other === 'DUPLICATE_SIGNATURE' &&
          after.splitLegs === before.splitLegs &&
          after.settledPayments === before.settledPayments,
        lines: [
          `Same payment again: ${same ?? 'ACCEPTED'}`,
          `Against a new payment: ${other ?? 'ACCEPTED'}`,
          describeCounts('Before', before),
          describeCounts('After (rejections are logged)', after),
        ],
      };
    });

  const breakSettlement = () =>
    run('atomic', async () => {
      const signed = await newSignedPayment();
      const before = await api.demoCounts(token);
      let code: string | null = 'TX_NOT_CONFIRMED';
      for (let attempt = 0; code === 'TX_NOT_CONFIRMED' && attempt < 20; attempt++) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, 2000));
        code = await refusal(api.confirmPayment(token, signed.paymentId, signed.signature, { failMidway: true }));
      }
      setBroken(signed);
      const after = await api.demoCounts(token);
      const untouched = COUNT_LABELS.every(([key]) => before[key] === after[key]);
      return {
        passed: code === 'DEMO_INJECTED_FAILURE' && untouched,
        lines: [
          `Server answered: ${code ?? 'ACCEPTED'} (injected after 3 of 5 split legs)`,
          describeCounts('Before', before),
          describeCounts('After', after),
        ],
      };
    });

  const retryBroken = () =>
    run('atomic', async () => {
      if (!broken) return { passed: false, lines: ['Nothing to retry.'] };
      const before = await api.demoCounts(token);
      const payment = await confirmPayment(token, broken.paymentId, broken.signature);
      setBroken(null);
      const after = await api.demoCounts(token);
      return {
        passed: payment.status === 'SETTLED',
        lines: ['Retried with the same signature.', describeCounts('Before', before), describeCounts('After', after)],
      };
    });

  const closed = !catalog.mode;
  const tests: { id: TestId; title: string; expect: string; action: string; start: () => void; disabled?: boolean }[] = [
    {
      id: 'claim',
      title: `Claim the drop ${PARALLEL} times at once`,
      expect: summary.drop.claimable
        ? 'Exactly one claim is accepted.'
        : 'No claim is accepted today. Move to the next day to see one succeed.',
      action: 'Run',
      start: claimRace,
    },
    {
      id: 'settle',
      title: `Confirm one payment ${PARALLEL} times at once`,
      expect: 'One settlement and five split legs.',
      action: 'Run',
      start: settleRace,
      disabled: closed,
    },
    {
      id: 'replay',
      title: 'Re-use an old signature',
      expect: payments.length ? 'Rejected; nothing is credited twice.' : 'Complete one purchase first.',
      action: 'Run',
      start: replay,
      disabled: closed || !payments.length,
    },
    {
      id: 'atomic',
      title: 'Fail a settlement half-way',
      expect: broken ? 'Nothing was written. Now retry the same payment.' : 'Nothing is written, and a retry succeeds.',
      action: broken ? 'Retry payment' : 'Run',
      start: broken ? retryBroken : breakSettlement,
      disabled: closed,
    },
  ];

  const toggle = (id: TestId) => setCollapsed((current) => ({ ...current, [id]: !current[id] }));

  return (
    <>
      <section className={styles.demoBar} aria-labelledby="demo-heading">
        <div className={styles.demoHead}>
          <div className={styles.demoText}>
            <h2 id="demo-heading" className={styles.overline}>
              Demo controls
            </h2>
            <p className={styles.note}>
              Each test calls the same endpoints the game uses.
              {catalog.mode === 'devnet' ? ' Payment tests send a real $1 devnet test transfer.' : ''}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void nextDay()}
            loading={busy === 'day'}
            disabled={Boolean(busy)}
          >
            Move to next day
          </Button>
        </div>

        {counts ? (
          <dl className={styles.counts}>
            {COUNT_LABELS.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd className={styles.number}>{formatCredits(counts[key])}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      <ol className={styles.tests} aria-live="polite">
        {tests.map((test, index) => {
          const result = results[test.id];
          return (
            <li key={test.id} className={styles.test} data-passed={result?.passed}>
              <span className={styles.testNumber} aria-hidden="true">
                {result ? (result.passed ? '✓' : '!') : index + 1}
              </span>
              <div className={styles.testBody}>
                <h2 className={styles.testTitle}>{test.title}</h2>
                <p className={styles.note}>{test.expect}</p>
              </div>
              <Button
                onClick={test.start}
                loading={busy === test.id}
                loadingLabel="Running"
                disabled={Boolean(busy) || test.disabled}
                aria-label={`${test.action}: ${test.title}`}
              >
                {test.action}
              </Button>
              {result ? (
                <div className={styles.testResult}>
                  <div className={styles.resultHead}>
                    <StatusIndicator tone={result.passed ? 'success' : 'error'}>
                      {result.passed ? 'Passed' : 'Check the result'}
                    </StatusIndicator>
                    <button
                      type="button"
                      className={styles.foldButton}
                      aria-expanded={!collapsed[test.id]}
                      aria-controls={`result-${test.id}`}
                      onClick={() => toggle(test.id)}
                    >
                      <ChevronDownIcon size={14} className={styles.chevron} data-open={!collapsed[test.id]} />
                      {collapsed[test.id] ? 'Show details' : 'Hide details'}
                      <span className="visually-hidden">: {test.title}</span>
                    </button>
                  </div>
                  <div
                    id={`result-${test.id}`}
                    className={styles.fold}
                    data-collapsed={Boolean(collapsed[test.id])}
                    inert={collapsed[test.id] || undefined}
                  >
                    <div>
                      <div className={styles.resultLines}>
                        {result.lines.map((line) => (
                          <p key={line}>{line}</p>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      <section className={`${styles.card} ${styles.auditCard}`} aria-labelledby="audit-heading">
        <div className={styles.cardHead}>
          <h2 id="audit-heading" className={styles.cardTitle}>
            Audit log
          </h2>
          <span className={styles.fine}>Latest {audit.length} of 100</span>
        </div>
        {audit.length ? (
          <ul className={styles.audit}>
            {audit.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.event}</strong>
                <span>
                  {Object.entries(entry.data)
                    .map(([key, value]) => `${key}=${String(value)}`)
                    .join(' · ')}
                </span>
                <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.note}>No audit rows yet.</p>
        )}
      </section>
    </>
  );
}
