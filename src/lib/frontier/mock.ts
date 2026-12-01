/**
 * Prototype data for Modules 1, 2, 3 and 5. The server for these modules does not exist yet, so the
 * screens run on this fixed roster. Avatars point at the real character catalog by slug.
 * Times are stored as offsets (minutes ago / minutes from now) so nothing is computed at import time.
 */
import type { FactionTheme, Rank } from '@/lib/types';
import type { AvatarSkin, MatchIdentity, TerritoryId } from './config';

export interface MockPlayer {
  id: string;
  username: string;
  faction: FactionTheme;
  characterSlug: string;
  rank: Rank;
  identity: MatchIdentity;
  skin: AvatarSkin;
  online: boolean;
  verified: boolean;
  acBalance: number;
  renown: number;
  status: string;
  territory: TerritoryId;
  dailyPoints: number;
  /** Places moved on the leaderboard since yesterday (+ up, - down). */
  rankChange: number;
  /** Wealth multiplier set by the server, 0–0.15. */
  multiplier: number;
}

const p = (
  id: string,
  username: string,
  faction: FactionTheme,
  characterSlug: string,
  rank: Rank,
  identity: MatchIdentity,
  skin: AvatarSkin,
  online: boolean,
  verified: boolean,
  acBalance: number,
  renown: number,
  territory: TerritoryId,
  dailyPoints: number,
  rankChange: number,
  multiplier: number,
  status: string,
): MockPlayer => ({
  id,
  username,
  faction,
  characterSlug,
  rank,
  identity,
  skin,
  online,
  verified,
  acBalance,
  renown,
  territory,
  dailyPoints,
  rankChange,
  multiplier,
  status,
});

export const PLAYERS: MockPlayer[] = [
  p('pl-01', 'OneEyedJack', 'outlaws', 'jericho-black', 'GUNSLINGER', 'MALE', 'MALE_GUNSLINGER', true, true, 18_400, 2_310, 'raven-hollows', 1_284, 2, 0.12, 'Buying the breakout, selling the funeral.'),
  p('pl-02', 'RedCandleRue', 'outlaws', 'ruby-callahan', 'OUTLAW', 'FEMALE', 'FEMALE_OUTLAW', true, true, 7_950, 1_640, 'widows', 1_102, 5, 0.08, 'If the wick is long, so is my patience. It is not.'),
  p('pl-03', 'ledger_lou', 'vance', 'henry-liang', 'LEGEND', 'MALE', 'MALE_GUNSLINGER', true, true, 64_200, 4_870, 'iron-vault', 1_496, 0, 0.15, 'Every coin has a column. Every column has a name.'),
  p('pl-04', 'SnakeOilSally', 'gamblers', 'evangeline-cross', 'OUTLAW', 'FEMALE', 'FEMALE_OUTLAW', true, false, 5_300, 1_120, 'badlands', 948, -1, 0.04, 'Tighter spreads than your Sunday corset.'),
  p('pl-05', 'Prairie.Ghost', 'outlaws', 'silas-crowe', 'DRIFTER', 'AMBIENT', 'DRIFTER_MASKED', true, false, 2_480, 690, 'broken-arrow', 612, 7, 0, 'Seen at dusk. Gone by dawn. Stop-loss set.'),
  p('pl-06', 'MarshalMoth', 'vance', 'thaddeus-grant', 'GUNSLINGER', 'MALE', 'MALE_GUNSLINGER', true, true, 22_900, 2_955, 'vance-line', 1_318, -2, 0.1, 'The Line holds because I hold it.'),
  p('pl-07', 'LadyLiquid', 'gamblers', 'celeste-monroe', 'LEGEND', 'FEMALE', 'FEMALE_OUTLAW', true, true, 71_350, 5_210, 'badlands', 1_533, 1, 0.15, 'I am the depth of the book, darling.'),
  p('pl-08', 'dustdevil_dee', 'outlaws', 'vesper-kincaid', 'OUTLAW', 'FEMALE', 'FEMALE_OUTLAW', false, true, 9_120, 1_480, 'raven-hollows', 874, -3, 0.06, 'First in at the bell, first out with your wallet.'),
  p('pl-09', 'AuditorAsh', 'vance', 'adelaide-marsh', 'GUNSLINGER', 'FEMALE', 'FEMALE_OUTLAW', true, true, 26_700, 3_020, 'ashwater', 1_207, 3, 0.11, 'Discrepancies found: you.'),
  p('pl-10', 'WhaleWatcher', 'gamblers', 'gideon-delacroix', 'GUNSLINGER', 'MALE', 'MALE_GUNSLINGER', false, true, 38_800, 2_640, 'widows', 1_051, -4, 0.13, 'The house always wins. I am the house.'),
  p('pl-11', 'GapRunnerGus', 'outlaws', 'elijah-stone', 'DRIFTER', 'MALE', 'MALE_GUNSLINGER', true, false, 1_960, 520, 'broken-arrow', 455, 4, 0, 'Overnight gaps are just ditches with ambition.'),
  p('pl-12', 'clerk.clara', 'vance', 'clara-whitfield', 'OUTLAW', 'FEMALE', 'FEMALE_OUTLAW', true, false, 6_410, 1_030, 'iron-vault', 823, 0, 0.05, 'Stamped, signed, settled. Next.'),
  p('pl-13', 'Arb_Julian', 'gamblers', 'julian-ashford', 'OUTLAW', 'MALE', 'MALE_GUNSLINGER', true, true, 8_870, 1_390, 'vance-line', 911, 2, 0.07, 'Two prices for one bottle? I will take both.'),
  p('pl-14', 'MarginMarcus', 'outlaws', 'marcus-hale', 'GREENHORN', 'MALE', 'MALE_GUNSLINGER', true, false, 1_250, 180, 'raven-hollows', 284, 9, 0, 'Fresh off the train. Already over-leveraged.'),
  p('pl-15', 'TheComptroller', 'vance', 'ingrid-holloway', 'LEGEND', 'FEMALE', 'FEMALE_OUTLAW', false, true, 58_100, 4_400, 'iron-vault', 1_402, -1, 0.15, 'Budgets are prayers with decimal points.'),
  p('pl-16', 'Underwriter_Chas', 'gamblers', 'charles-whitmore', 'DRIFTER', 'MALE', 'MALE_GUNSLINGER', true, false, 3_150, 610, 'ashwater', 538, -2, 0.02, 'I insure everything except your pride.'),
  p('pl-17', 'ShortSellCormac', 'outlaws', 'cormac-reyes', 'GUNSLINGER', 'MALE', 'DRIFTER_MASKED', true, true, 24_300, 2_780, 'vance-line', 1_166, 6, 0.1, 'Down is a direction too, partner.'),
  p('pl-18', 'Collector_Gus', 'vance', 'augustus-pryce', 'OUTLAW', 'MALE', 'MALE_GUNSLINGER', true, false, 7_700, 1_210, 'widows', 761, 1, 0.04, 'You owe the Bureau. The Bureau remembers.'),
  p('pl-19', 'RosalindTheMaker', 'gamblers', 'rosalind-vega', 'GUNSLINGER', 'FEMALE', 'FEMALE_OUTLAW', true, true, 29_400, 3_110, 'badlands', 1_244, 0, 0.12, 'I quote both sides and smile at each.'),
  p('pl-20', 'IronCrane', 'vance', 'victor-crane', 'GUNSLINGER', 'MALE', 'DRIFTER_MASKED', false, false, 19_800, 2_200, 'ashwater', 986, -5, 0.09, 'I do not negotiate. I enforce.'),
  p('pl-21', 'Tumbleweed_Tess', 'gamblers', 'celeste-monroe', 'GREENHORN', 'AMBIENT', 'DRIFTER_MASKED', true, false, 980, 95, 'broken-arrow', 198, 11, 0, 'Just here for the piano player.'),
  p('pl-22', 'Hollow.Wren', 'outlaws', 'vesper-kincaid', 'DRIFTER', 'AMBIENT', 'DRIFTER_MASKED', true, false, 2_210, 430, 'widows', 402, -1, 0, 'Quiet hands. Loud candles.'),
  p('pl-23', 'BureauBaxter', 'vance', 'victor-crane', 'DRIFTER', 'MALE', 'MALE_GUNSLINGER', true, false, 1_740, 360, 'vance-line', 377, 3, 0, 'Filed under: trouble.'),
  p('pl-24', 'SpreadQueen', 'gamblers', 'evangeline-cross', 'OUTLAW', 'FEMALE', 'FEMALE_OUTLAW', false, true, 10_400, 1_570, 'ashwater', 842, 2, 0.06, 'Bid, ask, and never tell.'),
];

export const playerById = (id: string) => PLAYERS.find((player) => player.id === id);

/* ---------------------------------------------------------------- Live Lounge */

export interface MockMessage {
  id: string;
  playerId: string;
  text: string;
  minutesAgo: number;
}

export const LOUNGE_MESSAGES: MockMessage[] = [
  { id: 'm-01', playerId: 'pl-03', text: 'Ledger closes at midnight. Bureau, make your entries count.', minutesAgo: 41 },
  { id: 'm-02', playerId: 'pl-07', text: 'Badlands are quiet tonight. Too quiet for my liking.', minutesAgo: 37 },
  { id: 'm-03', playerId: 'pl-02', text: 'Anyone seen who took the bounty on Ruby? Asking for a friend. The friend is me.', minutesAgo: 33 },
  { id: 'm-04', playerId: 'pl-17', text: 'Shorted the piano player. He is still playing. Respect.', minutesAgo: 29 },
  { id: 'm-05', playerId: 'pl-09', text: 'Ashwater Tribunal is three grinders short of a quorum. Saddle up.', minutesAgo: 24 },
  { id: 'm-06', playerId: 'pl-13', text: 'Buying drinks at the Saloon Table rate. Selling them back at High-Roller.', minutesAgo: 19 },
  { id: 'm-07', playerId: 'pl-05', text: '…', minutesAgo: 16 },
  { id: 'm-08', playerId: 'pl-01', text: 'Street Scrap anyone? Two hundred fifty and a handshake.', minutesAgo: 12 },
  { id: 'm-09', playerId: 'pl-19', text: 'Gamblers, Whispering Widows is in play. Point grinders to the mill.', minutesAgo: 9 },
  { id: 'm-10', playerId: 'pl-06', text: 'Vance Line holds. Bring paperwork or bring lead.', minutesAgo: 6 },
  { id: 'm-11', playerId: 'pl-14', text: 'first night here, who do I talk to about the slots', minutesAgo: 4 },
  { id: 'm-12', playerId: 'pl-04', text: 'The cabinets are still being wired, sugar. Grab a stool.', minutesAgo: 3 },
  { id: 'm-13', playerId: 'pl-11', text: 'Gap opened on Broken Arrow. Running it.', minutesAgo: 1 },
];

/** Lines the lounge "hears" every so often, so the room feels alive. */
export const AMBIENT_CHATTER: { playerId: string; text: string }[] = [
  { playerId: 'pl-21', text: 'Is the piano player taking requests?' },
  { playerId: 'pl-12', text: 'Reminder: Pardons are final. Read the fine print, outlaws.' },
  { playerId: 'pl-22', text: 'Candles are green on the Hollows tonight.' },
  { playerId: 'pl-16', text: 'Underwriting duels at fair odds. Fair to me.' },
  { playerId: 'pl-18', text: 'Collections are open. Form an orderly line.' },
  { playerId: 'pl-23', text: 'Filed three duel reports before supper.' },
];

/** Replies inside a private room, picked in order. */
export const ROOM_REPLIES = [
  'Thanks for the drink, partner.',
  'Now that is what I call manners on the frontier.',
  'So what brings you to the Bloody Raven tonight?',
  'Careful, the Bureau has ears at every table.',
  'Canvas is open for you. Do not tell the others.',
];

/** Someone already bought the player a drink: shows the recipient side of the flow. */
export const INCOMING_INVITE = { id: 'inv-incoming', playerId: 'pl-13', minutesAgo: 2 };

/* ---------------------------------------------------------------- Duels & bounties */

export interface MockDuelHistory {
  id: string;
  opponentId: string;
  tier: 'street' | 'saloon' | 'high';
  won: boolean;
  score: string;
  minutesAgo: number;
}

export const DUEL_HISTORY: MockDuelHistory[] = [
  { id: 'dh-1', opponentId: 'pl-11', tier: 'street', won: true, score: '2–1', minutesAgo: 55 },
  { id: 'dh-2', opponentId: 'pl-16', tier: 'saloon', won: false, score: '0–2', minutesAgo: 190 },
  { id: 'dh-3', opponentId: 'pl-23', tier: 'street', won: true, score: '2–0', minutesAgo: 410 },
];

/** Fixed character avatars eligible for the daily system bounty. */
export const BOUNTY_POOL = [
  { characterSlug: 'victor-crane', faction: 'vance' as FactionTheme, ac: 2_400, renown: 180, wornBy: 'pl-20' },
  { characterSlug: 'ruby-callahan', faction: 'outlaws' as FactionTheme, ac: 1_800, renown: 140, wornBy: 'pl-02' },
  { characterSlug: 'gideon-delacroix', faction: 'gamblers' as FactionTheme, ac: 3_100, renown: 220, wornBy: 'pl-10' },
  { characterSlug: 'adelaide-marsh', faction: 'vance' as FactionTheme, ac: 2_000, renown: 160, wornBy: 'pl-09' },
  { characterSlug: 'cormac-reyes', faction: 'outlaws' as FactionTheme, ac: 2_200, renown: 170, wornBy: 'pl-17' },
  { characterSlug: 'rosalind-vega', faction: 'gamblers' as FactionTheme, ac: 2_600, renown: 190, wornBy: 'pl-19' },
];

/** A bounty the player lost yesterday, so Instant Revenge can be tried straight away. */
export const SEEDED_BLOOD_DEBT = { hunterId: 'pl-06', bounty: 2_200, hoursLeft: 17 };

/* ---------------------------------------------------------------- Territories */

export interface MockTerritory {
  id: TerritoryId;
  control: Record<FactionTheme, number>;
  activePlayers: number;
  status: 'Held' | 'Contested' | 'Under siege' | 'Quorum short';
  activity: { minutesAgo: number; text: string }[];
}

export const TERRITORY_STATE: MockTerritory[] = [
  {
    id: 'iron-vault',
    control: { vance: 0.71, outlaws: 0.17, gamblers: 0.12 },
    activePlayers: 38,
    status: 'Held',
    activity: [
      { minutesAgo: 8, text: 'ledger_lou logged 220 points from Saloon Table duels.' },
      { minutesAgo: 31, text: 'A Gamblers raid party was turned back at the vault doors.' },
    ],
  },
  {
    id: 'ashwater',
    control: { vance: 0.38, gamblers: 0.34, outlaws: 0.28 },
    activePlayers: 21,
    status: 'Contested',
    activity: [
      { minutesAgo: 5, text: 'AuditorAsh posted a Saloon Table win (+90 points).' },
      { minutesAgo: 22, text: 'SpreadQueen claimed a system bounty in the Tribunal square.' },
    ],
  },
  {
    id: 'vance-line',
    control: { vance: 0.41, outlaws: 0.36, gamblers: 0.23 },
    activePlayers: 26,
    status: 'Under siege',
    activity: [
      { minutesAgo: 3, text: 'ShortSellCormac won a High-Roller Showdown on the rail.' },
      { minutesAgo: 17, text: 'MarshalMoth held the corridor with a 2–0 series.' },
    ],
  },
  {
    id: 'badlands',
    control: { gamblers: 0.68, outlaws: 0.19, vance: 0.13 },
    activePlayers: 34,
    status: 'Held',
    activity: [
      { minutesAgo: 11, text: 'LadyLiquid dealt 20 hands for the daily cap.' },
      { minutesAgo: 46, text: 'RosalindTheMaker pinned a Megaphone message for the syndicate.' },
    ],
  },
  {
    id: 'widows',
    control: { gamblers: 0.39, outlaws: 0.37, vance: 0.24 },
    activePlayers: 19,
    status: 'Contested',
    activity: [
      { minutesAgo: 9, text: 'RedCandleRue bought three rounds at the mill canteen.' },
      { minutesAgo: 27, text: 'WhaleWatcher lost a Street Scrap and went quiet.' },
    ],
  },
  {
    id: 'broken-arrow',
    control: { outlaws: 0.44, gamblers: 0.31, vance: 0.25 },
    activePlayers: 2,
    status: 'Quorum short',
    activity: [
      { minutesAgo: 14, text: 'Only 2 active grinders: sector control is frozen until a third rides in.' },
      { minutesAgo: 52, text: 'Prairie.Ghost was spotted crossing the ridge.' },
    ],
  },
  {
    id: 'raven-hollows',
    control: { outlaws: 0.74, gamblers: 0.14, vance: 0.12 },
    activePlayers: 41,
    status: 'Held',
    activity: [
      { minutesAgo: 2, text: 'OneEyedJack opened a Street Scrap at the saloon steps.' },
      { minutesAgo: 35, text: 'Bloody Raven chat hit 20 renown messages for the night.' },
    ],
  },
];

/* ---------------------------------------------------------------- Daily activity (the signed-in player) */

export const MY_ACTIVITY = {
  duelPoints: 180,
  hands: 9,
  loungeMinutes: 42,
  loungePointsPerMinute: 2,
  drinks: 1,
  drinkPoints: 25,
  pins: 0,
  pinPoints: 40,
  chatPointsPerMessage: 5,
  /** Set by the server for eligible holders; capped at POINTS.wealthMultiplierMax. */
  multiplier: 0.06,
  rankChange: 3,
  territory: 'raven-hollows' as TerritoryId,
};
