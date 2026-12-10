'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import Link from 'next/link';
import { useState } from 'react';
import { Avatar, FactionBadge, PageHeader, PlayerName, ProgressBar, Tabs, tabPanelProps, frontierStyles as f, type TabDef } from '@/components/frontier/ui';
import { ClockIcon, MapIcon } from '@/components/ui/Icons';
import { FACTION_NAME, FACTION_ORDER, FACTION_SHORT, LOUNGE, POINTS, TERRITORIES } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { msUntilEasternMidnight, useNow } from '@/lib/frontier/hooks';
import { MY_ACTIVITY } from '@/lib/frontier/mock';
import { formatCountdown, formatCredits } from '@/lib/format';
import type { FactionTheme } from '@/lib/types';
import styles from './Conquest.module.css';

type Board = 'global' | FactionTheme;

const territoryName = (id: string) => TERRITORIES.find((t) => t.id === id)?.short ?? '—';
const homeOf = (faction: FactionTheme) => TERRITORIES.find((t) => t.home === faction)?.id ?? MY_ACTIVITY.territory;
const pct = (value: number) => `+${Math.round(value * 100)}%`;

/** Today's points for the signed-in player, source by source. */
function useMyLedger() {
  const { state, posseOwned } = useFrontier();
  const handPoints = Math.min(MY_ACTIVITY.hands * POINTS.handPoints, POINTS.handDailyMax);
  const chatMessages = Math.min(state.renownMessages, POINTS.chatRenownMessages);
  const rows = [
    { source: 'Duels', detail: `${state.duels.filter((d) => d.won).length} series won`, points: MY_ACTIVITY.duelPoints, limit: 'No daily cap', remaining: '—' },
    {
      source: 'Card & slot hands',
      detail: `${MY_ACTIVITY.hands} hands × ${POINTS.handPoints} pts`,
      points: handPoints,
      limit: `${POINTS.handDailyMax} pts (${POINTS.handDailyMax / POINTS.handPoints} hands)`,
      remaining: `${(POINTS.handDailyMax - handPoints) / POINTS.handPoints} hands · ${POINTS.handDailyMax - handPoints} pts`,
      ratio: handPoints / POINTS.handDailyMax,
    },
    {
      source: 'Lounge time',
      detail: `${MY_ACTIVITY.loungeMinutes} min at the bar`,
      points: MY_ACTIVITY.loungeMinutes * MY_ACTIVITY.loungePointsPerMinute,
      limit: 'No daily cap',
      remaining: '—',
    },
    {
      source: 'Chat',
      detail: `${chatMessages} renown messages`,
      points: chatMessages * MY_ACTIVITY.chatPointsPerMessage,
      limit: `First ${LOUNGE.renownMessagesPerDay} messages`,
      remaining: `${LOUNGE.renownMessagesPerDay - chatMessages} messages`,
      ratio: chatMessages / LOUNGE.renownMessagesPerDay,
    },
    { source: 'Drinks', detail: `${MY_ACTIVITY.drinks} bought`, points: MY_ACTIVITY.drinks * MY_ACTIVITY.drinkPoints, limit: 'No daily cap', remaining: '—' },
    { source: 'Megaphone Pins', detail: `${MY_ACTIVITY.pins} pinned`, points: MY_ACTIVITY.pins * MY_ACTIVITY.pinPoints, limit: 'No daily cap', remaining: '—' },
  ];
  const base = rows.reduce((sum, row) => sum + row.points, 0);
  const wealth = Math.min(MY_ACTIVITY.multiplier, POINTS.wealthMultiplierMax);
  const boost = posseOwned ? POINTS.possePointBoost : 0;
  const final = Math.round(base * (1 + wealth + boost));
  return { rows, base, wealth, boost, final };
}

export function LeaderboardScreen() {
  const { me, players, state, characterBySlug } = useFrontier();
  const now = useNow(1000);
  const [board, setBoard] = useState<Board>('global');
  const ledger = useMyLedger();

  const rows = [
    ...players.map((p) => ({
      id: p.id,
      username: p.username,
      faction: p.faction,
      slug: p.characterSlug,
      verified: p.verified,
      points: p.dailyPoints,
      territory: p.territory,
      multiplier: p.multiplier,
      change: p.rankChange,
      me: false,
    })),
    {
      id: 'me',
      username: me.username,
      faction: me.faction,
      slug: me.characterSlug,
      verified: me.verified,
      points: ledger.final,
      territory: homeOf(me.faction),
      multiplier: ledger.wealth,
      change: MY_ACTIVITY.rankChange,
      me: true,
    },
  ]
    .filter((row) => board === 'global' || row.faction === board)
    .sort((a, b) => b.points - a.points);
  const myPlace = rows.findIndex((r) => r.me) + 1;

  const tabs: TabDef<Board>[] = [
    { id: 'global', label: 'Global' },
    ...FACTION_ORDER.map((t) => ({ id: t, label: FACTION_NAME[t] })),
  ];

  return (
    <div className={f.stack}>
      <PageHeader
        eyebrow="Module 5 · Daily Leaderboards"
        title="The Daily Ledger"
        description="Every point earned today, ranked. The board closes at midnight Eastern Time, when the Midnight Ledger Sweep moves the territory lines."
        actions={
          <Link href="/territories" className={styles.headerLink}>
            <MapIcon size={16} /> Conquest map
          </Link>
        }
      />

      <div className={styles.boardBar}>
        <span className={f.chip}>
          <ClockIcon size={12} /> Board closes in <strong className={f.mono}>{now ? formatCountdown(msUntilEasternMidnight(now)) : '--:--:--'}</strong>
        </span>
        <span className={`${f.chip} ${f.chipGold}`}>
          You: #{myPlace} {board === 'global' ? 'overall' : `in ${FACTION_SHORT[board as FactionTheme]}`} · {formatCredits(ledger.final)} pts
        </span>
      </div>

      <div className={f.split}>
        <div>
          <Tabs tabs={tabs} value={board} onChange={setBoard} label="Leaderboard" idBase="board" />
          <div {...tabPanelProps('board', board)}>
            <ol className={styles.podium} aria-label="Top three">
              {rows.slice(0, 3).map((row, index) => (
                <li key={row.id} data-place={index + 1} data-faction={row.faction}>
                  <div className={styles.champion} data-tilt="12">
                    <span data-glare aria-hidden="true" />
                    {characterBySlug(row.slug) ? <img src={characterBySlug(row.slug)?.portrait.src} alt="" /> : null}
                    <span className={styles.championName} data-pop>
                      {row.username}
                    </span>
                  </div>
                  <div className={styles.plinth}>
                    <strong>{index + 1}</strong>
                    <span>{formatCredits(row.points)} pts</span>
                  </div>
                </li>
              ))}
            </ol>
            <div className={styles.table} role="table" aria-label={`${board === 'global' ? 'Global' : FACTION_SHORT[board as FactionTheme]} leaderboard`}>
              <div className={styles.tableHead} role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">Player</span>
                <span role="columnheader">Faction</span>
                <span role="columnheader" className={styles.right}>
                  Daily points
                </span>
                <span role="columnheader">Territory</span>
                <span role="columnheader" className={styles.right}>
                  Wealth
                </span>
                <span role="columnheader" className={styles.right}>
                  Change
                </span>
              </div>
              {rows.map((row, index) => (
                <div key={row.id} role="row" className={styles.tableRow} data-me={row.me} data-top={index < 3} data-faction={row.faction}>
                  <span role="cell" className={styles.place}>
                    {index + 1}
                  </span>
                  <span role="cell" className={styles.playerCell}>
                    <Avatar slug={row.slug} faction={row.faction} name={row.username} size={32} />
                    <PlayerName
                      name={row.me ? `${row.username} (you)` : row.username}
                      verified={row.verified}
                      yellowBellyUntil={state.yellowBelly[row.id]}
                      now={now}
                    />
                  </span>
                  <span role="cell">
                    <FactionBadge faction={row.faction} compact />
                  </span>
                  <span role="cell" className={`${styles.right} ${styles.points}`}>
                    {formatCredits(row.points)}
                  </span>
                  <span role="cell" className={styles.muted}>
                    {territoryName(row.territory)}
                  </span>
                  <span role="cell" className={`${styles.right} ${styles.muted}`}>
                    {row.multiplier ? pct(row.multiplier) : '—'}
                  </span>
                  <span role="cell" className={`${styles.right} ${styles.change}`} data-dir={row.change > 0 ? 'up' : row.change < 0 ? 'down' : 'same'}>
                    {row.change > 0 ? `▲ ${row.change}` : row.change < 0 ? `▼ ${Math.abs(row.change)}` : '–'}
                    <span className="visually-hidden">{row.change > 0 ? ' places up' : row.change < 0 ? ' places down' : ' no change'}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className={`${f.stack} ${f.sticky}`} aria-label="Your points today">
          <section data-lit className={f.panel} aria-labelledby="ledger-title">
            <div className={f.panelHead}>
              <h2 id="ledger-title" className={f.panelSubtitle}>
                Daily activity ledger
              </h2>
              <span className={f.chip}>{formatCredits(ledger.base)} base pts</span>
            </div>
            <ul className={styles.ledger}>
              {ledger.rows.map((row) => (
                <li key={row.source}>
                  <div className={f.spread}>
                    <strong>{row.source}</strong>
                    <span className={styles.points}>+{formatCredits(row.points)}</span>
                  </div>
                  <span className={f.fine}>{row.detail}</span>
                  {'ratio' in row && row.ratio !== undefined ? <ProgressBar value={row.ratio} label={`${row.source} daily limit used`} /> : null}
                  <dl className={styles.ledgerFacts}>
                    <div>
                      <dt>Daily limit</dt>
                      <dd>{row.limit}</dd>
                    </div>
                    <div>
                      <dt>Still eligible</dt>
                      <dd>{row.remaining}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <section data-lit className={`${f.panel} ${f.panelGold}`} aria-labelledby="wealth-title">
            <h2 id="wealth-title" className={f.panelSubtitle}>
              Wealth multiplier
            </h2>
            <p className={f.fine}>Up to {pct(POINTS.wealthMultiplierMax)} for eligible Bullet Chips or verified $SLNGR holders. Your rate is set by the server.</p>
            <dl className={styles.breakdown}>
              <div>
                <dt>Base points</dt>
                <dd>{formatCredits(ledger.base)}</dd>
              </div>
              <div>
                <dt>Wealth multiplier</dt>
                <dd>{ledger.wealth ? pct(ledger.wealth) : 'Not eligible'}</dd>
              </div>
              <div>
                <dt>Posse Pass boost</dt>
                <dd>{ledger.boost ? pct(ledger.boost) : 'No pass'}</dd>
              </div>
              <div data-total>
                <dt>Final adjusted points</dt>
                <dd>{formatCredits(ledger.final)}</dd>
              </div>
            </dl>
            <div className={styles.multiplierBar} aria-hidden="true">
              <span style={{ width: `${(ledger.base / ledger.final) * 100}%` }} />
              <span style={{ width: `${((ledger.final - ledger.base) / ledger.final) * 100}%` }} data-bonus />
            </div>
            <p className={f.prototype}>Prototype values: points per duel, minute, drink and pin are placeholders until the scoring server ships.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
