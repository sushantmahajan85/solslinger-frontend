'use client';

import { useCallback, useEffect, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { StatePanel } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { useJourneyGuard, useSession } from '@/lib/session';
import { recoverPending } from '@/lib/slingerPay';
import { CounterTab } from './CounterTab';
import { LedgerTab } from './LedgerTab';
import { ProofTab } from './ProofTab';
import { ReceiptsTab } from './ReceiptsTab';
import { Sidebar } from './Sidebar';
import { useBankData } from './useBankData';
import styles from './Bank.module.css';

const TABS = [
  { id: 'counter', label: 'Counter' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'proof', label: 'Proof' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function BankScreen() {
  const allowed = useJourneyGuard('lobby');
  const { profile, token } = useSession();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('counter');
  const { data, error, refresh: refreshLedger } = useBankData(allowed ? token : null);
  const { refreshBank } = useFrontier();
  // Keep the shell's AC chip and sidebar card in step with the Bank's own figures.
  const refresh = useCallback(async () => {
    await Promise.all([refreshLedger(), refreshBank()]);
  }, [refreshLedger, refreshBank]);
  const walletAddress = profile?.walletAddress;

  // Finish any payment that was signed but never acknowledged (closed tab, dropped connection).
  useEffect(() => {
    if (!allowed || !token || !walletAddress) return;
    void recoverPending(token, walletAddress).then((settled) => {
      if (!settled.length) return;
      toast.show({ tone: 'success', title: 'Earlier payment confirmed', message: settled.map((p) => p.label).join(', ') });
      void refresh();
    });
  }, [allowed, token, walletAddress, toast, refresh]);

  if (!allowed || !token) {
    return (
      <div className={styles.pending}>
        <Spinner size={22} label="Loading" />
      </div>
    );
  }

  const tabs = TABS.filter((item) => item.id !== 'proof' || data?.catalog.demoTools);
  const mode = data?.catalog.mode;
  const counts: Partial<Record<TabId, number>> = data ? { receipts: data.payments.length, ledger: data.ledger.length } : {};

  return (
    <div className={styles.shell} data-faction={profile?.faction?.themeKey}>
      <div className={styles.layout} data-waiting={!data || undefined}>
        {data ? <Sidebar data={data} token={token} refresh={refresh} /> : null}

        <div className={styles.main}>
          {/* The shell header names the place; keep a page heading for screen readers. */}
          <h1 className="visually-hidden">The Bank</h1>

          {!data ? (
            error ? (
              <StatePanel tone="error" title="The Bank is unreachable" message={error} onRetry={() => void refresh()} />
            ) : (
              <StatePanel tone="loading" title="Opening your ledger" />
            )
          ) : (
            <>
              <div className={styles.tabsRow}>
                <div role="tablist" aria-label="Bank sections" className={styles.tabs}>
                  {tabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      id={`tab-${item.id}`}
                      aria-selected={tab === item.id}
                      aria-controls="bank-panel"
                      onClick={() => setTab(item.id)}
                    >
                      {item.label}
                      {counts[item.id] !== undefined ? <span className={styles.tabCount}>{counts[item.id]}</span> : null}
                    </button>
                  ))}
                </div>
                {mode ? <span className={styles.network}>{mode === 'devnet' ? 'Devnet test funds' : 'Sandbox mode'}</span> : null}
              </div>
              <div role="tabpanel" id="bank-panel" aria-labelledby={`tab-${tab}`} className={styles.panel}>
                {tab === 'counter' ? <CounterTab data={data} token={token} refresh={refresh} /> : null}
                {tab === 'receipts' ? <ReceiptsTab data={data} /> : null}
                {tab === 'ledger' ? <LedgerTab data={data} /> : null}
                {tab === 'proof' ? <ProofTab data={data} token={token} refresh={refresh} /> : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
