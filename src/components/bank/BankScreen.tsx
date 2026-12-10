'use client';

import { useCallback, useEffect, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { StatePanel } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { useJourneyGuard, useSession } from '@/lib/session';
import { useSandbox } from '@/lib/sandbox';
import { recoverPending } from '@/lib/slingerPay';
import { CounterTab } from './CounterTab';
import { LedgerTab } from './LedgerTab';
import { ProofTab } from './ProofTab';
import { ReceiptsTab } from './ReceiptsTab';
import { useBankData } from './useBankData';
import { VaultEntrance, VaultHero, useVaultDoor } from './Vault';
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
  // The Sandbox switch is in the lobby; here it only decides the badge.
  const [sandbox] = useSandbox();
  const { data, error, refresh: refreshLedger } = useBankData(allowed ? token : null);
  const { refreshBank } = useFrontier();
  // Keep the shell's BC chip in step with the Bank's own figures.
  const refresh = useCallback(async () => {
    await Promise.all([refreshLedger(), refreshBank()]);
  }, [refreshLedger, refreshBank]);
  const door = useVaultDoor(Boolean(data));
  const walletAddress = profile?.walletAddress;

  // Finish any payment that was signed but never acknowledged (closed tab, dropped connection). Two ways: confirm the
  // signatures this browser saved, and ask the API to find transfers on-chain by their memo, which also covers a
  // signature that was lost.
  useEffect(() => {
    if (!allowed || !token || !walletAddress) return;
    void Promise.all([
      recoverPending(token, walletAddress),
      api.recheckPayments(token).then((result) => result.payments).catch(() => []),
    ]).then(([saved, found]) => {
      const settled = [...saved, ...found.filter((p) => !saved.some((s) => s.id === p.id))];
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

  // The proof tests send payments, so they never run against real money.
  const tabs = TABS.filter(
    (item) => item.id !== 'proof' || (data?.catalog.demoTools && data.catalog.mode !== 'mainnet'),
  );
  const mode = data?.catalog.mode;
  // The Receipts badge counts every receipt you can open: real and sandbox (the tab shows the split).
  const counts: Partial<Record<TabId, number>> = data
    ? { receipts: data.payments.length + data.sandboxPayments.length, ledger: data.ledger.length }
    : {};

  return (
    <div className={styles.shell} data-faction={profile?.faction?.themeKey}>
      <div className={styles.layout}>
        {data && door.inside ? <VaultHero data={data} token={token} refresh={refresh} /> : null}

        <div className={styles.main}>
          {/* The shell header names the place; keep a page heading for screen readers. */}
          <h1 className="visually-hidden">The Bank</h1>

          {!data && error ? (
            <div className={styles.message}>
              <StatePanel tone="error" title="The Bank is unreachable" message={error} onRetry={() => void refresh()} />
            </div>
          ) : !data || !door.inside ? (
            <VaultEntrance open={Boolean(data)} onSkip={door.enter} />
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
                {mode ? (
                  <span className={styles.network}>
                    {sandbox && data?.catalog.sandbox
                      ? 'Sandbox: no tokens move'
                      : mode === 'mainnet'
                        ? 'Live: Solana mainnet'
                        : mode === 'devnet'
                          ? 'Devnet test funds'
                          : 'Sandbox mode'}
                  </span>
                ) : null}
              </div>
              <div role="tabpanel" id="bank-panel" aria-labelledby={`tab-${tab}`} className={styles.panel}>
                {tab === 'counter' ? <CounterTab data={data} token={token} /> : null}
                {tab === 'receipts' ? <ReceiptsTab data={data} token={token} refresh={refresh} /> : null}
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
