'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { ArrowLeftIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { StatePanel } from '@/components/ui/Status';
import { useToast } from '@/components/ui/Toast';
import { WalletChip } from '@/components/wallet/WalletChip';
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
  const { data, error, refresh } = useBankData(allowed ? token : null);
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
  const counts: Partial<Record<TabId, number>> = data
    ? { receipts: data.payments.length, ledger: data.ledger.length }
    : {};

  return (
    <div className={styles.shell} data-faction={profile?.faction?.themeKey}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <BrandMark href={null} compact />
          <Link href="/lobby" className={styles.back} aria-label="Back to the saloon">
            <ArrowLeftIcon size={16} /> <span>Back to the saloon</span>
          </Link>
          {mode ? <span className={styles.network}>{mode === 'devnet' ? 'Devnet test funds' : 'Sandbox mode'}</span> : null}
          <WalletChip />
        </div>
      </header>

      <div className={styles.layout}>
        {data ? <Sidebar data={data} token={token} refresh={refresh} /> : null}

        <main className={styles.main}>
          <div className={styles.intro}>
            <p className={styles.overline}>The Bleeding Banks</p>
            <h1 className={styles.title}>The Bank</h1>
            <p className={styles.subtitle}>Spend $SLINGER, follow every share, check every credit.</p>
          </div>

          {!data ? (
            error ? (
              <StatePanel tone="error" title="The Bank is unreachable" message={error} onRetry={() => void refresh()} />
            ) : (
              <StatePanel tone="loading" title="Opening your ledger" />
            )
          ) : (
            <>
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
                    {counts[item.id] !== undefined ? (
                      <span className={styles.tabCount}>
                        {counts[item.id]}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <div role="tabpanel" id="bank-panel" aria-labelledby={`tab-${tab}`} className={styles.panel}>
                {tab === 'counter' ? <CounterTab data={data} token={token} refresh={refresh} /> : null}
                {tab === 'receipts' ? <ReceiptsTab data={data} /> : null}
                {tab === 'ledger' ? <LedgerTab data={data} /> : null}
                {tab === 'proof' ? <ProofTab data={data} token={token} refresh={refresh} /> : null}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
