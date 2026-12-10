import { API_URL } from './config';
import type {
  AuditEntry,
  AvatarSkinId,
  BountyBoard,
  CanvasView,
  DuelLobby,
  DuelSeriesCard,
  DrinkInvite,
  LoungePin,
  LoungePlayer,
  LoungeState,
  Leaderboard,
  MatchIdentityId,
  MyPoints,
  TerritoryMap,
  PlayerCard,
  PrivateMessage,
  PrivateRoomSummary,
  Character,
  DemoCounts,
  Faction,
  Intel,
  LedgerEntry,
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
        // A photo upload sets its own multipart content type.
        ...(rest.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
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

/** One photo, sent as multipart form data in the "image" field. */
function imageForm(file: Blob) {
  const form = new FormData();
  form.append('image', file);
  return form;
}

const post = <T>(path: string, body: unknown, token?: string | null) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body), token });

export const api = {
  requestNonce: (walletAddress: string) =>
    post<{ nonce: string; message: string; expiresAt: string; usernameRequired: boolean }>('/auth/nonce', {
      walletAddress,
    }),
  usernameAvailable: (username: string) =>
    request<{ available: boolean; reason?: string }>(`/auth/username-available?username=${encodeURIComponent(username)}`),
  verify: (payload: {
    walletAddress: string;
    nonce: string;
    signature: string;
    ageConfirmed: boolean;
    username?: string;
  }) => post<{ token: string; profile: Profile }>('/auth/verify', payload),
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
   *  { message } for a Megaphone Pin. The API checks them before quoting. `sandbox` settles a simulated payment. */
  createPayment: (
    token: string,
    action: PaidActionId,
    params?: Record<string, string>,
    { sandbox = false }: { sandbox?: boolean } = {},
  ) => post<{ payment: Payment }>('/payments', { action, ...(params && { params }), ...(sandbox && { sandbox: true }) }, token),
  progression: (token: string) => request<Progression>('/me/progression', { token }),

  // Module 5: points, leaderboard, territories
  leaderboard: (token: string, faction?: string) =>
    request<Leaderboard>(`/leaderboard${faction ? `?faction=${encodeURIComponent(faction)}` : ''}`, { token }),
  myPoints: (token: string) => request<MyPoints>('/leaderboard/me', { token }),
  territories: (token: string) => request<TerritoryMap>('/territories', { token }),

  // Module 2: duels and bounties (the duel itself runs over the live connection)
  duels: (token: string) => request<DuelLobby>('/duels', { token }),
  bounties: (token: string) => request<BountyBoard>('/bounties', { token }),
  hunt: (token: string, bountyId: string) =>
    post<{ duel: DuelSeriesCard }>(`/bounties/${encodeURIComponent(bountyId)}/hunt`, {}, token),
  demoRunJob: (token: string, job: string) => post<{ ran: string }>(`/demo/run/${encodeURIComponent(job)}`, {}, token),
  demoClearCooldowns: (token: string) => post<{ cleared: number }>('/demo/clear-cooldowns', {}, token),

  // Module 1: Live Lounge
  lounge: (token: string) => request<LoungeState>('/lounge', { token }),
  loungePin: (token: string) => request<{ pin: LoungePin | null; queued: number }>('/lounge/pin', { token }),
  directory: (token: string, identity?: MatchIdentityId) =>
    request<{ players: PlayerCard[] }>(`/lounge/directory${identity ? `?identity=${identity}` : ''}`, { token }),
  setIdentity: (token: string, body: { skin?: AvatarSkinId; identity?: MatchIdentityId }) =>
    request<{ skin: AvatarSkinId | null; identity: MatchIdentityId | null }>('/lounge/identity', {
      method: 'PATCH',
      body: JSON.stringify(body),
      token,
    }),
  peek: (token: string, userId: string) =>
    post<{ url: string; durationMs: number; peeks: { used: number; limit: number } }>(`/lounge/peek/${encodeURIComponent(userId)}`, {}, token),
  myTeaser: (token: string) => request<{ url: string | null }>('/lounge/teaser', { token }),
  uploadTeaser: (token: string, file: Blob) => request<{ url: string }>('/lounge/teaser', { method: 'PUT', body: imageForm(file), token }),
  removeTeaser: (token: string) => request<{ hasTeaser: false }>('/lounge/teaser', { method: 'DELETE', token }),
  canvas: (token: string, userId: string | 'me') => request<CanvasView>(`/lounge/canvas/${encodeURIComponent(userId)}`, { token }),
  uploadCanvas: (token: string, slot: number, file: Blob) =>
    request<{ slot: number; url: string }>(`/lounge/canvas/${slot}`, { method: 'PUT', body: imageForm(file), token }),
  removeCanvas: (token: string, slot: number) => request<{ slot: number }>(`/lounge/canvas/${slot}`, { method: 'DELETE', token }),
  drinks: (token: string) => request<{ invites: DrinkInvite[] }>('/lounge/drinks', { token }),
  answerDrink: (token: string, id: string, accept: boolean) =>
    post<{ roomId: string | null }>(`/lounge/drinks/${encodeURIComponent(id)}/${accept ? 'accept' : 'decline'}`, {}, token),
  rooms: (token: string) => request<{ rooms: PrivateRoomSummary[] }>('/lounge/rooms', { token }),
  roomMessages: (token: string, roomId: string) =>
    request<{ messages: PrivateMessage[] }>(`/lounge/rooms/${encodeURIComponent(roomId)}/messages`, { token }),
  blocks: (token: string) => request<{ blocked: { at: string; player: PlayerCard }[] }>('/lounge/blocks', { token }),
  block: (token: string, userId: string) => post<{ blocked: true }>(`/lounge/blocks/${encodeURIComponent(userId)}`, {}, token),
  unblock: (token: string, userId: string) =>
    request<{ blocked: false }>(`/lounge/blocks/${encodeURIComponent(userId)}`, { method: 'DELETE', token }),
  intel: (token: string) => request<Intel>('/intel', { token }),
  demoResetPardon: (token: string) => post<{ ok: true }>('/demo/reset-pardon', {}, token),
  /** Players whose username contains `q` (empty: the newest players). Never lists the caller. */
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
