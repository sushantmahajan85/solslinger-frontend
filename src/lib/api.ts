import type { SolanaSignInInput } from '@solana/wallet-standard-features';
import { API_URL } from './config';
import type {
  AuditEntry,
  Character,
  DemoCounts,
  Faction,
  Intel,
  LedgerEntry,
  LoungePlayer,
  PaidActionId,
  Payment,
  PaymentCatalog,
  Profile,
  Progression,
  WalletSummary,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: { paymentId?: string },
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, headers, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      ...rest,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'The frontier is unreachable. Check your connection and try again.');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error?.code ?? 'UNKNOWN_ERROR',
      body?.error?.message ?? 'Something went wrong. Please try again.',
      body?.error?.details,
    );
  }
  return body as T;
}

const post = <T>(path: string, body: unknown, token?: string | null, signal?: AbortSignal) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body), token, signal });

// Sign-in must end in an error the player can retry, never a spinner that waits forever.
const signInDeadline = () => AbortSignal.timeout(30_000);

export const api = {
  requestNonce: (walletAddress: string) =>
    post<{ nonce: string; message: string; expiresAt: string; usernameRequired: boolean }>(
      '/auth/nonce',
      { walletAddress },
      null,
      signInDeadline(),
    ),
  requestSignInInput: () => post<{ input: SolanaSignInInput & { nonce: string; expirationTime: string } }>('/auth/siws', {}, null, signInDeadline()),
  usernameAvailable: (username: string) =>
    request<{ available: boolean; reason?: string }>(`/auth/username-available?username=${encodeURIComponent(username)}`),
  verify: (payload: {
    walletAddress: string;
    nonce: string;
    signature: string;
    /** Base64 of the message the wallet wrote, for a one-step mobile sign-in. */
    signedMessage?: string;
    ageConfirmed: boolean;
    username?: string;
  }) => post<{ token: string; profile: Profile }>('/auth/verify', payload, null, signInDeadline()),
  me: (token: string) => request<{ profile: Profile }>('/me', { token }),
  completeOnboarding: (token: string) => post<{ profile: Profile }>('/me/onboarding/complete', {}, token),
  chooseFaction: (token: string, faction: string) =>
    post<{ profile: Profile }>('/me/faction', { faction, acknowledgePermanent: true }, token),
  chooseCharacter: (token: string, character: string) =>
    post<{ profile: Profile }>('/me/character', { character }, token),
  wallet: (token: string) => request<WalletSummary>('/wallet', { token }),
  ledger: (token: string) => request<{ entries: LedgerEntry[] }>('/wallet/ledger', { token }),
  claimDailyDrop: (token: string) => post<WalletSummary & { claimed: number }>('/wallet/daily-claim', {}, token),
  paymentCatalog: (token: string) => request<PaymentCatalog>('/payments/catalog', { token }),
  /** The wallet's real $SLNGR holdings, read by the API from Solana (null while no token is configured). */
  tokenBalance: (token: string) =>
    request<{ balance: { amount: string; amountBase: string } | null }>('/payments/balance', { token }),
  /** `params` says what the purchase is for: { faction, character } for a pardon, { recipient } for a drink,
   *  { message } for a Megaphone Pin. The API checks them before quoting. */
  createPayment: (
    token: string,
    action: PaidActionId,
    params?: Record<string, string>,
    { sandbox = false }: { sandbox?: boolean } = {},
  ) => post<{ payment: Payment }>('/payments', { action, ...(params && { params }), ...(sandbox && { sandbox: true }) }, token),
  /** Other players who have entered the lounge (blocked players never appear). */
  loungeDirectory: (token: string) => request<{ players: LoungePlayer[] }>('/lounge/directory', { token }),
  searchUsers: (token: string, q: string) =>
    request<{ players: LoungePlayer[] }>(`/users/search?q=${encodeURIComponent(q)}`, { token }),
  confirmPayment: (token: string, id: string, signature: string, { failMidway = false } = {}) =>
    request<{ payment: Payment }>(`/payments/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ signature }),
      token,
      // Honoured only while the API runs with demo tools on.
      ...(failMidway && { headers: { 'x-demo-fail': 'mid-settlement' } }),
    }),
  payment: (token: string, id: string) =>
    request<{ payment: Payment }>(`/payments/${encodeURIComponent(id)}`, { token }),
  progression: (token: string) => request<Progression>('/me/progression', { token }),
  intel: (token: string) => request<Intel>('/intel', { token }),
  /** Real receipts by default; `sandbox` lists the simulated ones, which are kept apart. */
  payments: (token: string, kind: 'live' | 'sandbox' = 'live') =>
    request<{ payments: Payment[] }>(`/payments${kind === 'sandbox' ? '?kind=sandbox' : ''}`, { token }),
  /** Settles unpaid quotes whose transfer is already on-chain (a dropped connection, a lost signature). */
  recheckPayments: (token: string) => post<{ payments: Payment[] }>('/payments/recheck', {}, token),
  audit: (token: string) => request<{ entries: AuditEntry[] }>('/audit', { token }),
  demoCounts: (token: string) => request<DemoCounts>('/demo/counts', { token }),
  demoNextDay: (token: string) => post<{ day: string }>('/demo/next-day', {}, token),
  demoFaucet: (token: string) =>
    post<{ signature: string; slinger: number; lamports: number }>('/demo/faucet', {}, token),
  factions: () => request<{ factions: Faction[] }>('/factions'),
  factionCharacters: (slug: string) =>
    request<{ faction: Faction; characters: Character[] }>(`/factions/${encodeURIComponent(slug)}/characters`),
};
