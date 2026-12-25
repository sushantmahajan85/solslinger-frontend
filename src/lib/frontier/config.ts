/**
 * Every rule, price reference, limit and timing used by the Frontier modules (1, 2, 3 and 5).
 * Components read from here; nothing below is repeated elsewhere.
 *
 * Prices for paid actions come from the Module 4 payment catalog at runtime; the cents here are only
 * shown before the catalog has loaded.
 */
import type { FactionTheme, PaidActionId, Rank } from '@/lib/types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/* ---------------------------------------------------------------- Ranks (Module 3) */

export const RANK_ORDER: Rank[] = ['GREENHORN', 'DRIFTER', 'OUTLAW', 'GUNSLINGER', 'LEGEND'];

export const RANK_LABEL: Record<Rank, string> = {
  GREENHORN: 'Greenhorn',
  DRIFTER: 'Drifter',
  OUTLAW: 'Outlaw',
  GUNSLINGER: 'Gunslinger',
  LEGEND: 'Legend',
};

export type RankPathId = 'credits' | 'wallet';

/** Two independent ways to rank up. A player holds the higher of the two. */
export const RANK_PATHS: Record<RankPathId, { label: string; short: string; unit: 'ac' | 'usd'; thresholds: Record<Rank, number> }> = {
  credits: {
    label: 'Lifetime Bullet Chips',
    short: 'Bullet Chips path',
    unit: 'ac',
    thresholds: { GREENHORN: 0, DRIFTER: 20_000, OUTLAW: 35_000, GUNSLINGER: 50_000, LEGEND: 100_000 },
  },
  wallet: {
    label: '$SLNGR wallet value',
    short: '$SLNGR path',
    unit: 'usd',
    thresholds: { GREENHORN: 0, DRIFTER: 10, OUTLAW: 50, GUNSLINGER: 150, LEGEND: 500 },
  },
};

/* ---------------------------------------------------------------- Factions */

export const FACTION_SLUG: Record<FactionTheme, string> = {
  outlaws: 'outlaws',
  vance: 'vance-bureau',
  gamblers: 'gamblers',
};

export const FACTION_NAME: Record<FactionTheme, string> = {
  outlaws: 'The Outlaws',
  vance: 'The Vance Bureau',
  gamblers: 'The Gamblers',
};

export const FACTION_SHORT: Record<FactionTheme, string> = {
  outlaws: 'Outlaws',
  vance: 'Vance Bureau',
  gamblers: 'Gamblers',
};

export const FACTION_ORDER: FactionTheme[] = ['outlaws', 'gamblers', 'vance'];

export const themeFromSlug = (slug: string): FactionTheme =>
  (Object.entries(FACTION_SLUG).find(([, s]) => s === slug)?.[0] as FactionTheme | undefined) ?? 'outlaws';

/* ---------------------------------------------------------------- Paid actions (shared with Module 4) */

export const PAID_ACTION_FALLBACK: Record<PaidActionId, { label: string; usdCents: number }> = {
  POSSE_PASS: { label: 'Posse Pass', usdCents: 1000 },
  SYNDICATE_PARDON: { label: 'Syndicate Pardon', usdCents: 500 },
  DRINK: { label: 'Buy This Outlaw a Drink', usdCents: 200 },
  MEGAPHONE_PIN: { label: 'Megaphone Pin', usdCents: 100 },
};

/** The paid actions that really take effect when simulated in the sandbox, under the same rules as a real payment. */
export const SANDBOX_EFFECTS: readonly PaidActionId[] = ['POSSE_PASS', 'SYNDICATE_PARDON'];

export const POSSE_PASS_BENEFITS = [
  { title: 'Verified badge', detail: 'A brass seal beside your name everywhere in the Territories.' },
  { title: '12-image hidden Profile Canvas', detail: 'A private gallery, opened only to outlaws you share a drink with.' },
  { title: '+5% daily point boost', detail: 'Added to every point you earn toward the daily leaderboard.' },
  { title: 'Higher daily Bullet Chips drops', detail: 'Your Daily Drop pays out at the Posse rate.' },
  { title: '15 teaser peeks per day', detail: 'Up from 5 — flash more avatars in the Live Lounge.' },
];

export const PARDON = {
  lockDays: 90,
  /** Traitor Penalty applied at the next Midnight Ledger Sweep. */
  traitorRemove: 0.03,
  traitorAdd: 0.015,
};

/** What a Syndicate Pardon changes, shown before the player pays. */
export const PARDON_TERMS = [
  `You cannot switch factions again for ${PARDON.lockDays} days.`,
  'Your rank stays exactly as it is.',
  'Your Bullet Chips stay exactly as they are.',
  'Your items stay with you.',
  `A Traitor Penalty hits the territory map: −${PARDON.traitorRemove * 100}% sector control for your old faction, +${
    PARDON.traitorAdd * 100
  }% for your new one, marked as “Stolen Intel”.`,
];

/* ---------------------------------------------------------------- Live Lounge (Module 1) */

export const LOUNGE = {
  renownMessagesPerDay: 20,
  messageMaxLength: 280,
  peekDurationMs: 6_000,
  peeksPerDay: { free: 5, posse: 15 },
  megaphoneMaxLength: 120,
  megaphoneDurationMs: 5 * MINUTE,
  canvasSlots: 12,
  /** A drink invite nobody answers expires after this. */
  drinkInviteTtlMs: 10 * MINUTE,
  /** Prototype only: how long the simulated recipient takes to answer. */
  simulatedReplyMs: [3_500, 7_000] as const,
};

export type MatchIdentity = 'MALE' | 'FEMALE' | 'AMBIENT';
export type AvatarSkin = 'MALE_GUNSLINGER' | 'FEMALE_OUTLAW' | 'DRIFTER_MASKED';

export const IDENTITY_LABEL: Record<MatchIdentity, string> = { MALE: 'Male', FEMALE: 'Female', AMBIENT: 'Ambient' };
export const SKIN_LABEL: Record<AvatarSkin, string> = {
  MALE_GUNSLINGER: 'Male Gunslinger',
  FEMALE_OUTLAW: 'Female Outlaw',
  DRIFTER_MASKED: 'Masked Drifter',
};

/* ---------------------------------------------------------------- Duels & bounties (Module 2) */

export const COUNTY_TAX = 0.1;

export type DuelTierId = 'street' | 'saloon' | 'high';

export const DUEL_TIERS: { id: DuelTierId; name: string; stake: number; blurb: string }[] = [
  { id: 'street', name: 'Street Scrap', stake: 250, blurb: 'A scuffle in the mud. Cheap lead, quick lessons.' },
  { id: 'saloon', name: 'Saloon Table', stake: 1_000, blurb: 'The house standard. Chairs scrape back when it starts.' },
  { id: 'high', name: 'High-Roller Showdown', stake: 5_000, blurb: 'The whole room goes quiet. Only one walks out richer.' },
];

export const tierById = (id: DuelTierId) => DUEL_TIERS.find((t) => t.id === id) ?? DUEL_TIERS[0];

/** Gross pot, County Tax and the winner's take for a stake held by each player. */
export function duelMath(stake: number) {
  const pot = stake * 2;
  const tax = Math.round(pot * COUNTY_TAX);
  return { stake, pot, tax, payout: pot - tax };
}

/** Prototype timings. Production: the server picks the draw moment and decides every round. */
export const DUEL_TIMING = {
  winsNeeded: 2,
  opponentAcceptMs: [1_400, 2_800] as const,
  readyMs: 1_400,
  countdownStepMs: 750,
  countdownSteps: 3,
  /** Randomised hold between the countdown and DRAW!. */
  drawDelayMs: [1_200, 3_600] as const,
  opponentReactionMs: [240, 460] as const,
  roundTimeoutMs: 15_000,
  roundResultMs: 1_900,
};

export const REMATCH_COOLDOWN_MS = 90 * MINUTE;

export const BOUNTY = {
  targetsPerDay: 3,
  actionsPerDay: 1,
  defaultTier: 'saloon' as DuelTierId,
  hunterMinimum: 1_000,
  standYourGroundBonus: 0.25,
  revengeWindowMs: DAY,
  cowardMinimum: 500,
  cowardRate: 0.2,
  yellowBellyMs: DAY,
  yellowBellyRenownPenalty: 0.15,
};

export const cowardTax = (stolenBounty: number) => Math.max(BOUNTY.cowardMinimum, Math.round(stolenBounty * BOUNTY.cowardRate));

export type MedalId = 'cold-cocked' | 'untouchable' | 'blood-debt' | 'headhunter';

export const MEDALS: { id: MedalId; name: string; requirement: string; goal: number }[] = [
  { id: 'cold-cocked', name: 'Cold-Cocked', requirement: 'Win 5 duel series in a row.', goal: 5 },
  { id: 'untouchable', name: 'Untouchable', requirement: 'Win a Stand Your Ground defense.', goal: 1 },
  { id: 'blood-debt', name: 'Blood Debt Collected', requirement: 'Win an Instant Revenge duel.', goal: 1 },
  { id: 'headhunter', name: 'Headhunter', requirement: 'Claim 3 system bounties.', goal: 3 },
];

/* ---------------------------------------------------------------- Leaderboard & territories (Module 5) */

export const POINTS = {
  handPoints: 5,
  handDailyMax: 100,
  chatRenownMessages: LOUNGE.renownMessagesPerDay,
  wealthMultiplierMax: 0.15,
  possePointBoost: 0.05,
};

export type TerritoryId = 'iron-vault' | 'ashwater' | 'vance-line' | 'badlands' | 'widows' | 'broken-arrow' | 'raven-hollows';

export const TERRITORIES: {
  id: TerritoryId;
  name: string;
  short: string;
  type: string;
  home: FactionTheme | null;
}[] = [
  { id: 'iron-vault', name: 'The Iron Vault District', short: 'I.V. District', type: 'Vance Bureau home base', home: 'vance' },
  { id: 'ashwater', name: 'Ashwater Tribunal', short: 'Ashwater', type: 'Contested border', home: null },
  { id: 'vance-line', name: 'The Vance Line Corridor', short: 'Vance Line', type: 'Contested supply artery', home: null },
  { id: 'badlands', name: 'The Badlands Strip', short: 'Badlands', type: 'Gamblers home base', home: 'gamblers' },
  { id: 'widows', name: 'Whispering Widows', short: 'Widows', type: 'Contested industrial badlands', home: null },
  { id: 'broken-arrow', name: 'West Broken Arrow', short: 'Broken Arrow', type: 'Contested frontier wilderness', home: null },
  { id: 'raven-hollows', name: 'Bloody Raven Hollows', short: 'Raven Hollows', type: 'Outlaws home base', home: 'outlaws' },
];

export const SWEEP = {
  minActivePlayers: 3,
  hegemonyTax: 0.1,
  underdogRally: 0.25,
};

export const TIME = { MINUTE, HOUR, DAY };
