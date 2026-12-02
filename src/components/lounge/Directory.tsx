'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useState } from 'react';
import { Avatar, EmptyState, FactionBadge, PlayerName, RankBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { EyeIcon, SearchIcon } from '@/components/ui/Icons';
import { FACTION_ORDER, FACTION_SHORT, IDENTITY_LABEL, RANK_LABEL, RANK_ORDER, SKIN_LABEL, type MatchIdentity } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import type { FactionTheme, Rank } from '@/lib/types';
import type { LoungeActions } from './LoungeScreen';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

const IDENTITIES: MatchIdentity[] = ['MALE', 'FEMALE', 'AMBIENT'];

export function Directory({ actions }: { actions: LoungeActions }) {
  const { players, state, characterBySlug } = useFrontier();
  const { now } = useLounge();
  const [query, setQuery] = useState('');
  const [identity, setIdentity] = useState<MatchIdentity | 'all'>('all');
  const [faction, setFaction] = useState<FactionTheme | 'all'>('all');
  const [rank, setRank] = useState<Rank | 'all'>('all');
  const [presence, setPresence] = useState<'all' | 'online' | 'offline'>('all');

  // Matchmaking identity only: avatar skin never takes part in filtering.
  const shown = players.filter(
    (p) =>
      (identity === 'all' || p.identity === identity) &&
      (faction === 'all' || p.faction === faction) &&
      (rank === 'all' || p.rank === rank) &&
      (presence === 'all' || (presence === 'online') === p.online) &&
      (!query.trim() || p.username.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const filtered = identity !== 'all' || faction !== 'all' || rank !== 'all' || presence !== 'all' || query.trim() !== '';

  return (
    <div className={f.stack}>
      <div className={styles.filters}>
        <label className={`${f.field} ${styles.filterSearch}`}>
          <span className={f.fieldLabel}>Search</span>
          <span className={f.searchBox}>
            <SearchIcon size={16} />
            <input className={f.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Username" />
          </span>
        </label>
        <div className={f.field}>
          <span className={f.fieldLabel}>Matchmaking identity</span>
          <Select
            value={identity}
            onChange={setIdentity}
            aria-label="Matchmaking identity"
            options={[
              { value: 'all', label: 'Any identity' },
              ...IDENTITIES.map((id) => ({ value: id, label: IDENTITY_LABEL[id] })),
            ]}
          />
        </div>
        <div className={f.field}>
          <span className={f.fieldLabel}>Faction</span>
          <Select
            value={faction}
            onChange={setFaction}
            aria-label="Faction"
            options={[
              { value: 'all', label: 'All factions' },
              ...FACTION_ORDER.map((t) => ({ value: t, label: FACTION_SHORT[t] })),
            ]}
          />
        </div>
        <div className={f.field}>
          <span className={f.fieldLabel}>Rank</span>
          <Select
            value={rank}
            onChange={setRank}
            aria-label="Rank"
            options={[
              { value: 'all', label: 'Any rank' },
              ...RANK_ORDER.map((r) => ({ value: r, label: RANK_LABEL[r] })),
            ]}
          />
        </div>
        <div className={f.field}>
          <span className={f.fieldLabel}>Status</span>
          <Select
            value={presence}
            onChange={setPresence}
            aria-label="Status"
            options={[
              { value: 'all', label: 'Online and away' },
              { value: 'online', label: 'Online now' },
              { value: 'offline', label: 'Away' },
            ]}
          />
        </div>
      </div>
      <div className={f.spread}>
        <p className={f.fine} aria-live="polite">
          {shown.length} {shown.length === 1 ? 'outlaw' : 'outlaws'} found · filtered by matchmaking identity, never by avatar skin
        </p>
        {filtered ? (
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              setQuery('');
              setIdentity('all');
              setFaction('all');
              setRank('all');
              setPresence('all');
            }}
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {shown.length ? (
        <ul className={styles.directoryGrid} data-deal>
          {shown.map((player) => (
            <li key={player.id}>
              <article className={styles.playerCard} data-tilt="8" data-faction={player.faction}>
              <span data-glare aria-hidden="true" />
              <span className={styles.cardArt} aria-hidden="true">
                {characterBySlug(player.characterSlug) ? <img src={characterBySlug(player.characterSlug)?.portrait.src} alt="" loading="lazy" /> : null}
              </span>
              <div className={styles.playerCardTop} data-pop>
                <button type="button" className={styles.avatarButton} onClick={() => actions.peek(player.id)} aria-label={`Flash peek ${player.username}`}>
                  <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={52} />
                </button>
                <div className={styles.playerCardName}>
                  <PlayerName name={player.username} verified={player.verified} yellowBellyUntil={state.yellowBelly[player.id]} now={now} />
                  <span className={f.fine}>
                    <span className={f.onlineDot} data-online={player.online} aria-hidden="true" /> {player.online ? 'Online' : 'Away'}
                  </span>
                </div>
              </div>
              <div className={f.row}>
                <FactionBadge faction={player.faction} compact />
                <RankBadge rank={player.rank} />
              </div>
              <dl className={styles.playerFacts}>
                <div>
                  <dt>Identity</dt>
                  <dd>{IDENTITY_LABEL[player.identity]}</dd>
                </div>
                <div>
                  <dt>Skin</dt>
                  <dd>{SKIN_LABEL[player.skin]}</dd>
                </div>
              </dl>
              <p className={styles.playerStatus}>“{player.status}”</p>
              <div className={styles.playerCardActions}>
                <Button variant="secondary" onClick={() => actions.openPlayer(player.id)}>
                  View profile
                </Button>
                <button type="button" className={f.iconSquare} aria-label={`Flash peek ${player.username}`} onClick={() => actions.peek(player.id)}>
                  <EyeIcon size={16} />
                </button>
              </div>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No outlaws match" message="Widen the filters or clear the search." />
      )}
    </div>
  );
}
