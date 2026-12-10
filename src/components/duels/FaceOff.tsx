'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useRef, useState } from 'react';
import { Avatar, EmptyState, PlayerName, RankBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, RevolverIcon, SearchIcon } from '@/components/ui/Icons';
import { COUNTY_TAX, DUEL_TIERS, FACTION_ORDER, FACTION_SHORT, duelMath, tierById, type DuelTierId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration } from '@/lib/frontier/hooks';
import type { LoungePlayer } from '@/components/lounge/useLounge';
import { formatCredits } from '@/lib/format';
import { useReducedMotion } from '@/lib/useReducedMotion';
import type { FactionTheme } from '@/lib/types';
import styles from './FaceOff.module.css';

/** Why this player cannot be called out at this stake right now, or null if they can. */
function blockedBecause(stake: number, acBalance: number, cooldownUntil: number, now: number | null) {
  if (now !== null && cooldownUntil > now) return `Rematch in ${formatShortDuration(cooldownUntil - now)}`;
  if (acBalance < stake) return `You need ${formatCredits(stake - acBalance)} more BC`;
  return null;
}

function Fighter({ side, faction, src, slug, name, children }: { side: 'me' | 'them'; faction: FactionTheme; src?: string; slug: string; name: string; children: React.ReactNode }) {
  return (
    <div className={styles.fighter} data-side={side} data-faction={faction}>
      <div className={styles.portrait} key={`${slug}-${name}`}>
        {src ? <img src={src} alt="" /> : <Avatar slug={slug} faction={faction} name={name} size={96} />}
      </div>
      <div className={styles.plate}>{children}</div>
    </div>
  );
}

/** Holds the face-off and the line-up. On phones the line-up comes first, so a pick shows right below it. */
export function DuelArena({ children }: { children: React.ReactNode }) {
  return <div className={styles.arena}>{children}</div>;
}

/** The two duelists, the wager between them, and the call-out. */
export function FaceOff({
  opponent,
  tierId,
  onTier,
  onChallenge,
  now,
  cooldowns,
}: {
  opponent: LoungePlayer | null;
  tierId: DuelTierId;
  onTier: (id: DuelTierId) => void;
  onChallenge: () => void;
  now: number | null;
  /** Rematch cooldowns from the server: opponent id -> until (ms). */
  cooldowns: Record<string, number>;
}) {
  const { me, acBalance, characterBySlug } = useFrontier();
  const tier = tierById(tierId);
  const math = duelMath(tier.stake);
  const blocked = opponent ? blockedBecause(tier.stake, acBalance, cooldowns[opponent.id] ?? 0, now) : 'Pick an outlaw below';

  return (
    <section className={styles.stage} aria-label="Your next duel">
      <Fighter side="me" faction={me.faction} src={me.character?.portrait.src} slug={me.characterSlug} name={me.username}>
        <PlayerName name={me.username} verified={me.verified} />
        <span className={styles.rank}>
          <RankBadge rank={me.rank} />
        </span>
        <span className={styles.purse}>{formatCredits(acBalance)} BC</span>
      </Fighter>

      <div className={styles.middle}>
        <span className={styles.versus} aria-hidden="true">
          VS
        </span>

        <div className={styles.wagers} role="radiogroup" aria-label="Choose your wager">
          {DUEL_TIERS.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={t.id === tierId} className={styles.wager} data-tier={t.id} title={t.blurb} onClick={() => onTier(t.id)}>
              <span className={styles.chip} aria-hidden="true" />
              <strong>{formatCredits(t.stake)} BC</strong>
              <span>{t.name}</span>
            </button>
          ))}
        </div>

        <dl className={styles.pot}>
          <div>
            <dt>Pot</dt>
            <dd>{formatCredits(math.pot)}</dd>
          </div>
          <div>
            <dt>County Tax {COUNTY_TAX * 100}%</dt>
            <dd>−{formatCredits(math.tax)}</dd>
          </div>
          <div data-tone="gold">
            <dt>Winner gets</dt>
            <dd>{formatCredits(math.payout)} BC</dd>
          </div>
        </dl>

        <Button size="lg" fullWidth icon={<RevolverIcon size={18} />} disabled={Boolean(blocked)} onClick={onChallenge}>
          {opponent && !blocked ? 'Call them out' : (blocked ?? 'Call them out')}
        </Button>
      </div>

      {opponent ? (
        <Fighter side="them" faction={opponent.faction} src={characterBySlug(opponent.characterSlug)?.portrait.src} slug={opponent.characterSlug} name={opponent.username}>
          <PlayerName name={opponent.username} verified={opponent.verified} yellowBellyUntil={opponent.yellowBellyUntil} now={now} />
          <span className={styles.rank}>
            <RankBadge rank={opponent.rank} />
          </span>
          <span className={styles.purse}>{formatCredits(opponent.renown)} renown</span>
        </Fighter>
      ) : (
        <div className={styles.fighter} data-side="them">
          <div className={styles.portrait}>
            <span className={styles.unknown}>?</span>
          </div>
        </div>
      )}
    </section>
  );
}

type Filter = 'ready' | 'all' | FactionTheme;

/** Everyone online, as one sideways row of portraits. */
export function StreetLineup({
  players,
  selectedId,
  stake,
  onSelect,
  now,
  cooldowns,
}: {
  players: LoungePlayer[];
  selectedId: string | null;
  stake: number;
  onSelect: (id: string) => void;
  now: number | null;
  cooldowns: Record<string, number>;
}) {
  const { acBalance, characterBySlug } = useFrontier();
  const reducedMotion = useReducedMotion();
  const [filter, setFilter] = useState<Filter>('ready');
  const [query, setQuery] = useState('');
  const rail = useRef<HTMLUListElement>(null);

  // "Ready": no rematch cooldown with them. Whether they can cover the stake is checked by the server.
  const isReady = (p: LoungePlayer) => !(now !== null && (cooldowns[p.id] ?? 0) > now);
  const q = query.trim().toLowerCase();
  const shown = players.filter((p) => (filter === 'all' || (filter === 'ready' ? isReady(p) : p.faction === filter)) && (!q || p.username.toLowerCase().includes(q)));
  const filters: { id: Filter; label: string }[] = [
    { id: 'ready', label: `Ready (${players.filter(isReady).length})` },
    { id: 'all', label: `All (${players.length})` },
    ...FACTION_ORDER.map((t) => ({ id: t, label: FACTION_SHORT[t] })),
  ];

  const scroll = (direction: 1 | -1) => {
    const el = rail.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  // A new filter starts from the first face again.
  useEffect(() => {
    rail.current?.scrollTo({ left: 0 });
  }, [filter]);

  return (
    <section className={styles.street} aria-labelledby="street-title">
      <div className={styles.streetHead}>
        <h2 id="street-title" className={f.panelTitle}>
          Outlaws on the street
        </h2>
        <div className={styles.tools}>
          <div className={styles.filters} role="group" aria-label="Filter outlaws">
            {filters.map((item) => (
              <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <label className={`${f.searchBox} ${styles.search}`}>
            <span className="visually-hidden">Search outlaws by name</span>
            <SearchIcon size={16} />
            <input className={f.input} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name" />
          </label>
        </div>
      </div>

      {shown.length ? (
        <div className={styles.railWrap}>
          <button type="button" className={styles.arrow} data-dir="back" aria-label="Show earlier outlaws" onClick={() => scroll(-1)}>
            <ArrowLeftIcon size={18} />
          </button>
          <ul ref={rail} className={styles.rail}>
            {shown.map((player) => {
              const src = characterBySlug(player.characterSlug)?.portrait.srcSmall;
              const blocked = blockedBecause(stake, acBalance, cooldowns[player.id] ?? 0, now);
              return (
                <li key={player.id}>
                  <button
                    type="button"
                    className={styles.face}
                    data-faction={player.faction}
                    data-blocked={Boolean(blocked)}
                    aria-pressed={player.id === selectedId}
                    aria-label={`Face ${player.username}${blocked ? `. ${blocked}` : ''}`}
                    onClick={() => onSelect(player.id)}
                  >
                    {src ? <img src={src} alt="" loading="lazy" /> : <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={64} />}
                    {now !== null && (cooldowns[player.id] ?? 0) > now ? (
                      <span className={styles.wait}>
                        <ClockIcon size={12} /> {formatShortDuration(cooldowns[player.id] - now)}
                      </span>
                    ) : null}
                    <span className={styles.faceText}>
                      <strong>{player.username}</strong>
                      <span>{formatCredits(player.renown)} renown</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className={styles.arrow} data-dir="next" aria-label="Show more outlaws" onClick={() => scroll(1)}>
            <ArrowRightIcon size={18} />
          </button>
        </div>
      ) : (
        <EmptyState title="Nobody here fits" message="Try another filter, or pick a smaller wager." />
      )}
    </section>
  );
}
