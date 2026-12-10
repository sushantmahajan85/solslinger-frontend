'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Avatar, EmptyState, FactionBadge, PageHeader, PlayerName, ProgressBar, Tabs, tabPanelProps, frontierStyles as f, type TabDef } from '@/components/frontier/ui';
import { toPlayer } from '@/components/lounge/useLounge';
import { ClockIcon, MapIcon } from '@/components/ui/Icons';
import { api } from '@/lib/api';
import { FACTION_NAME, FACTION_ORDER, FACTION_SHORT, FACTION_SLUG, LOUNGE, POINTS, TERRITORIES } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { msUntilEasternMidnight, useNow } from '@/lib/frontier/hooks';
import { formatCountdown, formatCredits } from '@/lib/format';
import type { FactionTheme, Leaderboard, MyPoints, PointsSourceId } from '@/lib/types';
import styles from './Conquest.module.css';

type Board = 'global' | FactionTheme;

// Points count toward the faction's home sector.
const homeName = (faction: FactionTheme) => TERRITORIES.find((t) => t.home === faction)?.short ?? '—';
const pct = (bps: number) => `+${Math.round(bps / 100)}%`;

const SOURCES: { id: PointsSourceId[]; label: string; limit: string; cap?: number }[] = [
  { id: ['DUEL_WIN', 'DUEL_PLAYED'], label: 'Duels', limit: 'No daily cap' },
  { id: ['HAND'], label: 'Card & slot hands', limit: `${POINTS.handDailyMax} pts (${POINTS.handDailyMax / POINTS.handPoints} hands)`, cap: POINTS.handDailyMax },
  { id: ['LOUNGE_TIME'], label: 'Lounge time', limit: '1 pt per 5 min, 30 a day', cap: 30 },
  { id: ['CHAT'], label: 'Chat', limit: `First ${LOUNGE.renownMessagesPerDay} messages`, cap: LOUNGE.renownMessagesPerDay },
  { id: ['DRINK'], label: 'Drinks', limit: 'No daily cap' },
  { id: ['PIN'], label: 'Megaphone Pins', limit: 'No daily cap' },
];

export function LeaderboardScreen() {
  const { token, characterBySlug, posseOwned, progression } = useFrontier();
  const now = useNow(1000);
  const [board, setBoard] = useState<Board>('global');
  const [data, setData] = useState<Leaderboard | null>(null);
  const [mine, setMine] = useState<MyPoints | null>(null);

  const load = useCallback(() => {
    api
      .leaderboard(token, board === 'global' ? undefined : FACTION_SLUG[board])
      .then(setData)
      .catch(() => undefined);
    api
      .myPoints(token)
      .then(setMine)
      .catch(() => undefined);
  }, [token, board]);

  // The board moves all day; it is reloaded every 30 seconds.
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const rows = (data?.entries ?? []).map((entry) => ({ ...entry, player: toPlayer(entry.player), me: entry.player.id === progression?.id }));
  const ledger = SOURCES.map((source) => {
    const parts = (mine?.sources ?? []).filter((s) => source.id.includes(s.source));
    const points = parts.reduce((sum, s) => sum + s.points, 0);
    const base = parts.reduce((sum, s) => sum + s.base, 0);
    return { ...source, points, base, count: parts.reduce((sum, s) => sum + s.count, 0) };
  });
  const base = ledger.reduce((sum, row) => sum + row.base, 0);
  const multiplierBps = mine?.multiplierBps ?? 0;
  const passBps = posseOwned ? POINTS.possePointBoost * 10_000 : 0;
  const wealthBps = Math.max(0, multiplierBps - passBps);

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
          You: {data?.me.position ? `#${data.me.position}` : 'unranked'} {board === 'global' ? 'overall' : `in ${FACTION_SHORT[board as FactionTheme]}`} ·{' '}
          {formatCredits(data?.me.points ?? 0)} pts
        </span>
      </div>

      <div className={f.split}>
        <div>
          <Tabs tabs={tabs} value={board} onChange={setBoard} label="Leaderboard" idBase="board" />
          <div {...tabPanelProps('board', board)}>
            {rows.length ? (
              <>
                <ol className={styles.podium} aria-label="Top three">
                  {rows.slice(0, 3).map((row) => (
                    <li key={row.player.id} data-place={row.position} data-faction={row.player.faction}>
                      <div className={styles.champion} data-tilt="12">
                        <span data-glare aria-hidden="true" />
                        {characterBySlug(row.player.characterSlug) ? <img src={characterBySlug(row.player.characterSlug)?.portrait.src} alt="" /> : null}
                        <span className={styles.championName} data-pop>
                          {row.player.username}
                        </span>
                      </div>
                      <div className={styles.plinth}>
                        <strong>{row.position}</strong>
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
                    <span role="columnheader">Counts for</span>
                    <span role="columnheader" className={styles.right}>
                      Renown
                    </span>
                    <span role="columnheader" className={styles.right}>
                      Change
                    </span>
                  </div>
                  {rows.map((row) => {
                    const change = row.change ?? 0;
                    return (
                      <div key={row.player.id} role="row" className={styles.tableRow} data-me={row.me} data-top={row.position <= 3} data-faction={row.player.faction}>
                        <span role="cell" className={styles.place}>
                          {row.position}
                        </span>
                        <span role="cell" className={styles.playerCell}>
                          <Avatar slug={row.player.characterSlug} faction={row.player.faction} name={row.player.username} size={32} />
                          <PlayerName
                            name={row.me ? `${row.player.username} (you)` : row.player.username}
                            verified={row.player.verified}
                            yellowBellyUntil={row.player.yellowBellyUntil}
                            now={now}
                          />
                        </span>
                        <span role="cell">
                          <FactionBadge faction={row.player.faction} compact />
                        </span>
                        <span role="cell" className={`${styles.right} ${styles.points}`}>
                          {formatCredits(row.points)}
                        </span>
                        <span role="cell" className={styles.muted}>
                          {homeName(row.player.faction)}
                        </span>
                        <span role="cell" className={`${styles.right} ${styles.muted}`}>
                          {formatCredits(row.player.renown)}
                        </span>
                        <span role="cell" className={`${styles.right} ${styles.change}`} data-dir={change > 0 ? 'up' : change < 0 ? 'down' : 'same'}>
                          {row.change === null ? 'new' : change > 0 ? `▲ ${change}` : change < 0 ? `▼ ${Math.abs(change)}` : '–'}
                          <span className="visually-hidden">{change > 0 ? ' places up' : change < 0 ? ' places down' : ' no change'}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState title={data ? 'No points on the board yet today' : 'Reading the ledger…'} message={data ? 'Duel, chat or spend time in the lounge to get on it.' : undefined} />
            )}
          </div>
        </div>

        <aside className={`${f.stack} ${f.sticky}`} aria-label="Your points today">
          <section data-lit className={f.panel} aria-labelledby="ledger-title">
            <div className={f.panelHead}>
              <h2 id="ledger-title" className={f.panelSubtitle}>
                Daily activity ledger
              </h2>
              <span className={f.chip}>{formatCredits(base)} base pts</span>
            </div>
            <ul className={styles.ledger}>
              {ledger.map((row) => (
                <li key={row.label}>
                  <div className={f.spread}>
                    <strong>{row.label}</strong>
                    <span className={styles.points}>+{formatCredits(row.points)}</span>
                  </div>
                  <span className={f.fine}>
                    {row.count} {row.count === 1 ? 'award' : 'awards'} today
                  </span>
                  {row.cap ? <ProgressBar value={Math.min(1, row.base / row.cap)} label={`${row.label} daily limit used`} /> : null}
                  <dl className={styles.ledgerFacts}>
                    <div>
                      <dt>Daily limit</dt>
                      <dd>{row.limit}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <section data-lit className={`${f.panel} ${f.panelGold}`} aria-labelledby="wealth-title">
            <h2 id="wealth-title" className={f.panelSubtitle}>
              Multipliers
            </h2>
            <p className={f.fine}>Applied as points are earned: the Posse Pass adds 5%, and holding Bullet Chips adds up to 15% (5% each at 25k, 50k and 100k BC).</p>
            <dl className={styles.breakdown}>
              <div>
                <dt>Base points</dt>
                <dd>{formatCredits(base)}</dd>
              </div>
              <div>
                <dt>Wealth multiplier (now)</dt>
                <dd>{wealthBps ? pct(wealthBps) : 'Not eligible'}</dd>
              </div>
              <div>
                <dt>Posse Pass boost</dt>
                <dd>{passBps ? pct(passBps) : 'No pass'}</dd>
              </div>
              <div data-total>
                <dt>Points today</dt>
                <dd>{formatCredits(mine?.total ?? 0)}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
