export type FactionTheme = 'outlaws' | 'vance' | 'gamblers';

export type NextStep = 'onboarding' | 'faction' | 'character' | 'lobby';

export interface Portrait {
  src: string;
  srcSmall: string;
  width: number;
  height: number;
  alt: string;
}

export interface Faction {
  id: string;
  slug: string;
  name: string;
  metaphor: string;
  tagline: string;
  description: string;
  themeKey: FactionTheme;
  order: number;
  cover?: Portrait | null;
  characterCount?: number;
}

export interface Character {
  id: string;
  slug: string;
  name: string;
  title: string;
  lore: string;
  background: string;
  portrait: Portrait;
  faction: Pick<Faction, 'slug' | 'name' | 'metaphor' | 'themeKey'> | null;
  order: number;
}

export type Rank = 'GREENHORN' | 'DRIFTER' | 'OUTLAW' | 'GUNSLINGER' | 'LEGEND';

/** Module 3: rank on both paths, the Posse Pass and the pardon status (GET /me/progression). */
export interface Progression {
  id: string;
  rank: Rank;
  paths: {
    lifetimeAc: { value: number; rank: Rank; thresholds: Record<Rank, number> };
    /** `value` and `held` are null when the $SLNGR balance cannot be read. */
    slingerUsd: { value: number | null; held: string | null; rank: Rank | null; thresholds: Record<Rank, number> };
  };
  pass: { owned: boolean; grantedAt: string | null };
  pardon: { cooldownDays: number; lastSwitchedAt: string | null; availableAt: string | null };
}

/** Intel Archive: every rival faction with its characters (cards and bios). */
export interface Intel {
  factions: (Faction & { characters: Character[] })[];
}

export interface WalletSummary {
  wallet: {
    balance: number;
    lifetimeEarned: number;
    openedOn: string;
    ledgerSum: number;
    ledgerEntries: number;
    reconciled: boolean;
  };
  drop: {
    day: string;
    rank: Rank;
    /** What a claim pays now (every missed day included), or the next day's drop while nothing is due. */
    amount: number;
    claimable: boolean;
    blocked: 'FIRST_DAY' | 'CLAIMED' | null;
    nextClaimAt: string | null;
  };
  /** `passAmount` is what a Posse Pass holder gets at that rank. */
  dropTable: { rank: Rank; amount: number; passAmount?: number }[];
}

export interface LedgerEntry {
  id: number;
  type: 'SIGNUP_GRANT' | 'WELCOME_BONUS' | 'DAILY_DROP';
  amount: number;
  balanceAfter: number;
  reference: string;
  createdAt: string;
}

export type PaidActionId = 'POSSE_PASS' | 'SYNDICATE_PARDON' | 'DRINK' | 'MEGAPHONE_PIN';
export type SplitLegId = 'BURN' | 'USDY' | 'PAXG' | 'SOL' | 'REWARD_POOL';
export type PaymentMode = 'mock' | 'devnet' | 'mainnet';

/** Real token transfers verified on-chain (devnet test tokens or mainnet $SLNGR). */
export const isOnChain = (mode: PaymentMode | null | undefined): mode is 'devnet' | 'mainnet' =>
  mode === 'devnet' || mode === 'mainnet';

/** The Posse Pass as stored by the API: bought once, never expires. */
export interface PossePassStatus {
  owned: boolean;
  grantedAt: string | null;
}

export interface PaymentCatalog {
  /** null while paid actions are switched off. */
  mode: PaymentMode | null;
  demoTools: boolean;
  /** The API can settle simulated (sandbox) payments that change nothing real. */
  sandbox?: boolean;
  priceUsd: number;
  token: { symbol: string; decimals: number; mint: string | null };
  vaultAddress: string | null;
  split: { leg: SplitLegId; label: string; bps: number }[];
  actions: {
    id: PaidActionId;
    label: string;
    usdCents: number;
    amount: string;
    legs: { leg: SplitLegId; bps: number; amount: string }[];
  }[];
}

export interface Payment {
  id: string;
  action: PaidActionId;
  label: string;
  status: 'PENDING' | 'SETTLED';
  mode: PaymentMode;
  usdCents: number;
  priceUsd: number;
  amountBase: string;
  amount: string;
  vaultAddress: string;
  mintAddress: string | null;
  memo: string;
  txSignature: string | null;
  /** On-chain proof: the wallet that signed, and the slot and block time of the transfer. Null in sandbox. Older APIs omit them. */
  payerAddress?: string | null;
  confirmedSlot?: string | null;
  blockTime?: string | null;
  createdAt: string;
  settledAt: string | null;
  legs: { leg: SplitLegId; bps: number; amountBase: string; amount: string; simulated: boolean }[];
}

export interface AuditEntry {
  id: number;
  event: string;
  paymentId: string | null;
  data: Record<string, unknown>;
  createdAt: string;
}

export interface DemoCounts {
  balance: number;
  ledgerEntries: number;
  settledPayments: number;
  splitLegs: number;
  auditRows: number;
}

/** Module 3: rank on both paths, Posse Pass, renown and pardon status (GET /me/progression). */
export interface Progression {
  rank: Rank;
  paths: {
    lifetimeAc: { value: number; rank: Rank; thresholds: Record<Rank, number> };
    /** null when the $SLNGR balance cannot be read. */
    slingerUsd: { value: number | null; held: string | null; rank: Rank | null; thresholds: Record<Rank, number> };
  };
  pass: { owned: boolean; grantedAt: string | null };
  renown: number;
  /** The player's own id (to tell their side of duels and chats apart). */
  id: string;
  duelWinStreak: number;
  yellowBellyUntil: string | null;
  medals: { medal: 'COLD_COCKED' | 'UNTOUCHABLE' | 'BLOOD_DEBT' | 'HEADHUNTER'; earnedAt: string }[];
  bountiesClaimed: number;
  pardon: { cooldownDays: number; lastSwitchedAt: string | null; availableAt: string | null };
}

export interface IntelPlayer {
  username: string | null;
  renown: number;
  rank: Rank;
  verified: boolean;
  faction: Faction | null;
  character: Character | null;
}

/** Intel Archive: rival factions with their characters, and the most notorious rival players. */
export interface Intel {
  factions: (Faction & { characters: Character[] })[];
  mostWanted: IntelPlayer[];
}

/* ---------------------------------------------------------------- Module 5: points, leaderboard, territories */

export type PointsSourceId = 'DUEL_WIN' | 'DUEL_PLAYED' | 'HAND' | 'LOUNGE_TIME' | 'CHAT' | 'DRINK' | 'PIN';

export interface LeaderboardEntry {
  position: number;
  points: number;
  /** Places moved since yesterday (+ up); null if not on yesterday's board. */
  change: number | null;
  player: PlayerCard;
}

export interface Leaderboard {
  day: string;
  faction: string | null;
  entries: LeaderboardEntry[];
  me: { points: number; position: number | null };
}

export interface MyPoints {
  day: string;
  total: number;
  multiplierBps: number;
  sources: { source: PointsSourceId; points: number; base: number; count: number }[];
}

export interface TerritoryMap {
  sweptDay: string | null;
  nextSweepDay: string;
  factions: { id: string; slug: string; name: string; themeKey: string }[];
  territories: {
    slug: string;
    name: string;
    short: string;
    kind: 'HOME' | 'CONTESTED';
    homeFaction: string | null;
    holder: string | null;
    /** Control share per faction slug, in basis points. */
    shares: Record<string, number>;
  }[];
  today: { faction: string; active: number; points: number; average: number; counts: boolean }[];
}

/* ---------------------------------------------------------------- Module 2: duels and bounties */

export interface DuelSeriesCard {
  id: string;
  tier: 'STREET' | 'SALOON' | 'HIGH';
  kind: 'NORMAL' | 'BOUNTY' | 'REVENGE';
  status: 'INVITED' | 'ACTIVE' | 'FINISHED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED';
  challenger: PlayerCard;
  opponent: PlayerCard;
  challengerStake: number;
  opponentStake: number;
  /** Rounds won, keyed by player id. */
  score: Record<string, number>;
  winnerId: string | null;
  forfeitById: string | null;
  payout: number;
  tax: number;
  inviteExpiresAt: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface DuelRoundEvent {
  seriesId: string;
  n: number;
  phase: 'ready' | 'draw' | 'result';
  score: Record<string, number>;
  winnerId?: string;
  ms?: number | null;
  falseStartBy?: string | null;
}

export interface DuelLobby {
  tiers: { id: DuelSeriesCard['tier']; stake: number; pot: number; payout: number }[];
  live: { seriesId: string; n: number; phase: string; score: Record<string, number> } | null;
  invites: DuelSeriesCard[];
  history: DuelSeriesCard[];
  cooldowns: { opponentId: string; until: string }[];
}

export interface BountyCard {
  id: string;
  ac: number;
  renown: number;
  status: 'OPEN' | 'CLAIMED' | 'DEFENDED';
  resolvedById: string | null;
  target: PlayerCard;
  mine: boolean;
  sameFaction: boolean;
}

export interface RevengeCard {
  id: string;
  role: 'CHALLENGER' | 'HUNTER';
  status: 'OPEN' | 'WON' | 'LOST' | 'COWARD' | 'EXPIRED';
  bountyAc: number;
  fine: number | null;
  expiresAt: string;
  hunter: PlayerCard | null;
  target: PlayerCard | null;
}

export interface BountyBoard {
  day: string;
  actionUsed: { role: string; bountyId: string } | null;
  hunterMinimum: number;
  balance: number;
  bounties: BountyCard[];
  revenge: RevengeCard[];
}

/* ---------------------------------------------------------------- Module 1: Live Lounge */

export type AvatarSkinId = 'MALE_GUNSLINGER' | 'FEMALE_OUTLAW' | 'DRIFTER_MASKED';
export type MatchIdentityId = 'MALE' | 'FEMALE' | 'AMBIENT';

/** How the server shows any player in a list. */
/** A player as the username search lists them. */
export interface LoungePlayer {
  id: string;
  username: string | null;
  faction: { slug: string; name: string; themeKey: FactionTheme } | null;
  character: { slug: string; name: string } | null;
  verified: boolean;
  online: boolean;
}

export interface PlayerCard {
  id: string;
  username: string | null;
  faction: { slug: string; name: string; themeKey: string } | null;
  character: { slug: string; name: string } | null;
  rank: Rank;
  verified: boolean;
  renown: number;
  skin: AvatarSkinId | null;
  identity: MatchIdentityId | null;
  hasTeaser: boolean;
  /** Ducked a revenge call-out: Yellow-Belly until this time. */
  yellowBellyUntil: string | null;
  online: boolean;
}

export interface LoungeMessage {
  id: number;
  body: string;
  renown: number;
  at: string;
  from: PlayerCard;
}

export interface LoungePin {
  id: string;
  message: string;
  startsAt: string;
  endsAt: string;
  from: PlayerCard;
}

export interface LoungeState {
  messages: LoungeMessage[];
  pin: LoungePin | null;
  queued: number;
  me: {
    /** The player's own id, to tell their messages and invites apart. */
    id: string;
    skin: AvatarSkinId | null;
    identity: MatchIdentityId | null;
    hasTeaser: boolean;
    renownMessages: { used: number; cap: number };
    peeks: { used: number; limit: number };
  };
}

export type DrinkStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export interface DrinkInvite {
  id: string;
  status: DrinkStatus;
  expiresAt: string;
  createdAt: string;
  roomId: string | null;
  from: PlayerCard;
  to: PlayerCard;
}

export interface PrivateRoomSummary {
  id: string;
  with: PlayerCard;
  lastMessage: { body: string; at: string } | null;
  createdAt: string;
}

export interface PrivateMessage {
  id: number;
  roomId: string;
  /** The sender's player id. */
  from: string;
  body: string;
  at: string;
}

export interface CanvasView {
  slots: number;
  images: { slot: number; url: string }[];
}

export interface Profile {
  walletAddress: string;
  username: string | null;
  ageConfirmedAt: string | null;
  onboardingCompletedAt: string | null;
  factionLockedAt: string | null;
  characterLockedAt: string | null;
  faction: Faction | null;
  character: Character | null;
  nextStep: NextStep;
  /** Absent only on an API that predates the Posse Pass. */
  pass?: PossePassStatus;
}
