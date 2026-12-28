'use client';

import type { Adapter, WalletError } from '@solana/wallet-adapter-base';
import { WalletProvider } from '@solana/wallet-adapter-react';
import { useCallback, useMemo, useState } from 'react';
import { ToastProvider } from '@/components/ui/Toast';
import { ENABLE_DEV_WALLET } from '@/lib/config';
import { SessionProvider } from '@/lib/session';
import { DevBurnerWalletAdapter } from './DevBurnerAdapter';
import './registerMobileWallet';

export function AppProviders({ children }: { children: React.ReactNode }) {
  // Phantom, Solflare, Backpack and other Wallet Standard wallets register themselves automatically.
  const wallets = useMemo<Adapter[]>(() => (ENABLE_DEV_WALLET ? [new DevBurnerWalletAdapter()] : []), []);

  // A failed connection is shown to the player with a retry. Signing errors are handled by the session.
  const [connectError, setConnectError] = useState<string | null>(null);
  const onError = useCallback((error: WalletError) => {
    if (error.name !== 'WalletConnectionError' && error.name !== 'WalletNotReadyError') return;
    console.error('[wallet] connection failed', error);
    setConnectError('Could not connect to your wallet. Make sure it is installed and unlocked, then try again.');
  }, []);
  const clearConnectError = useCallback(() => setConnectError(null), []);

  return (
    <WalletProvider wallets={wallets} autoConnect onError={onError}>
      <SessionProvider connectError={connectError} onClearConnectError={clearConnectError}>
        <ToastProvider>{children}</ToastProvider>
      </SessionProvider>
    </WalletProvider>
  );
}
