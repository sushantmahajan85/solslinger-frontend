'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { LedgerEntry, Payment, PaymentCatalog, WalletSummary } from '@/lib/types';

export interface BankData {
  summary: WalletSummary;
  ledger: LedgerEntry[];
  catalog: PaymentCatalog;
  /** Real receipts only. */
  payments: Payment[];
  /** Simulated (sandbox) receipts, kept apart from the real ones. */
  sandboxPayments: Payment[];
}

async function loadBank(token: string): Promise<BankData> {
  const summary = await api.wallet(token);
  const [{ entries }, catalog, live, sandbox] = await Promise.all([
    api.ledger(token),
    api.paymentCatalog(token),
    api.payments(token),
    api.payments(token, 'sandbox'),
  ]);
  // Each list is also filtered here, so a sandbox receipt can never appear among the real ones.
  return {
    summary,
    ledger: entries,
    catalog,
    payments: live.payments.filter((p) => p.mode !== 'mock'),
    sandboxPayments: sandbox.payments.filter((p) => p.mode === 'mock'),
  };
}

/** Everything the Bank shows. `refresh` reloads it without blanking the screen. */
export function useBankData(token: string | null) {
  const [data, setData] = useState<BankData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const next = await loadBank(token);
      setData(next);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    loadBank(token)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return { data, error, refresh };
}
