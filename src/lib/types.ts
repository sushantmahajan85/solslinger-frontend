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
    amount: number;
    claimable: boolean;
    blocked: 'FIRST_DAY' | 'CLAIMED' | null;
    nextClaimAt: string | null;
  };
  dropTable: { rank: Rank; amount: number }[];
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
export type PaymentMode = 'mock' | 'devnet';

export interface PaymentCatalog {
  /** null while paid actions are switched off. */
  mode: PaymentMode | null;
  demoTools: boolean;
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
    /** null when the $SLINGER balance cannot be read. */
    slingerUsd: { value: number | null; held: string | null; rank: Rank | null; thresholds: Record<Rank, number> };
  };
  pass: { owned: boolean; grantedAt: string | null };
  renown: number;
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

/* ---------------------------------------------------------------- Module 1: Live Lounge */

export type AvatarSkinId = 'MALE_GUNSLINGER' | 'FEMALE_OUTLAW' | 'DRIFTER_MASKED';
export type MatchIdentityId = 'MALE' | 'FEMALE' | 'AMBIENT';

/** How the server shows any player in a list. */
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
}
