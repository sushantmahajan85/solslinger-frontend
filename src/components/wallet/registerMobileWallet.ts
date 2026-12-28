import { registerMwa } from '@solana-mobile/wallet-standard-mobile';
import { SOLANA_CHAIN } from '@/lib/config';

// Solana's Mobile Wallet Adapter as a Wallet Standard wallet: in Chrome on Android it hands requests to Phantom,
// Solflare and other installed wallet apps. It registers nothing on other devices, and replaces the older
// adapter that wallet-adapter-react would otherwise add itself.
if (typeof window !== 'undefined') {
  registerMwa({
    appIdentity: { name: 'Solslinger', uri: window.location.origin, icon: 'icon.png' },
    chains: [SOLANA_CHAIN],
  });
}
