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

/** A player as the lounge directory lists them. */
export interface LoungePlayer {
  id: string;
  username: string | null;
  faction: { slug: string; name: string; themeKey: FactionTheme } | null;
  character: { slug: string; name: string } | null;
  verified: boolean;
  online: boolean;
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
