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

export const SOLANA_CHAIN = ON_DEVNET ? 'solana:devnet' : 'solana:mainnet';

export const explorerTxUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}${ON_DEVNET ? '?cluster=devnet' : ''}`;

export const explorerAddressUrl = (address: string) =>
  `https://explorer.solana.com/address/${address}${ON_DEVNET ? '?cluster=devnet' : ''}`;
