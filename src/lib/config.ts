export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

// Exposes an in-browser test wallet so the full flow can be exercised without a wallet extension.
// Never enable this in production.
export const ENABLE_DEV_WALLET = process.env.NEXT_PUBLIC_ENABLE_DEV_WALLET === 'true';

export const MINIMUM_AGE = 18;

// Solana mainnet by default. The public endpoint is rate-limited; set NEXT_PUBLIC_SOLANA_RPC_URL to a
// dedicated mainnet RPC for real traffic. Purchases are simulated, so the browser sends no transactions.
export const SOLANA_RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

// Pointing the RPC at devnet (for the devnet demo mode) also points Explorer links at devnet.
const ON_DEVNET = /devnet/i.test(SOLANA_RPC_URL);

// Dev branch only: when the API runs with DEVNET=true its payments are in 'devnet' mode, and those transfers
// go through devnet whatever NEXT_PUBLIC_SOLANA_RPC_URL says. Nothing to configure on the frontend.
const DEVNET_RPC_URL = 'https://api.devnet.solana.com';

/** The RPC a payment of this mode must use. */
export const rpcFor = (mode?: string | null): string =>
  mode === 'devnet' && !ON_DEVNET ? DEVNET_RPC_URL : SOLANA_RPC_URL;

export const explorerTxUrl = (signature: string, mode?: string | null) =>
  `https://explorer.solana.com/tx/${signature}${ON_DEVNET || mode === 'devnet' ? '?cluster=devnet' : ''}`;

export const explorerAddressUrl = (address: string, mode?: string | null) =>
  `https://explorer.solana.com/address/${address}${ON_DEVNET || mode === 'devnet' ? '?cluster=devnet' : ''}`;
