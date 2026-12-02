'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useState } from 'react';
import { EmptyState, FactionBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Dialog } from '@/components/ui/Dialog';
import { SearchIcon } from '@/components/ui/Icons';
import { FACTION_ORDER, FACTION_SHORT, themeFromSlug } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { PLAYERS } from '@/lib/frontier/mock';
import type { Character, FactionTheme } from '@/lib/types';
import styles from './Profile.module.css';

/** Notoriety 1–5: how many outlaws ride under this face, weighted by their rank. */
function notoriety(slug: string) {
  const riders = PLAYERS.filter((p) => p.characterSlug === slug);
  const weight = riders.reduce((sum, p) => sum + ['GREENHORN', 'DRIFTER', 'OUTLAW', 'GUNSLINGER', 'LEGEND'].indexOf(p.rank) + 1, 0);
  return Math.max(1, Math.min(5, Math.round(weight / 2)));
}

function Stars({ value }: { value: number }) {
  return (
    <span className={styles.stars} aria-label={`Notoriety ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} data-on={n <= value} aria-hidden="true" />
      ))}
    </span>
  );
}

export function IntelArchive() {
  const { me, characters } = useFrontier();
  const [filter, setFilter] = useState<FactionTheme | 'all'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Character | null>(null);

  if (!characters) return <EmptyState title="Opening the archive…" message="Fetching the dossiers." />;

  const enemyFactions = FACTION_ORDER.filter((t) => t !== me.faction);
  const enemies = characters.characters.filter((c) => c.faction && themeFromSlug(c.faction.slug) !== me.faction);
  const shown = enemies.filter((c) => {
    const theme = themeFromSlug(c.faction?.slug ?? '');
    const matchesFaction = filter === 'all' || theme === filter;
    const q = query.trim().toLowerCase();
    return matchesFaction && (!q || `${c.name} ${c.title}`.toLowerCase().includes(q));
  });

  return (
    <div className={f.stack}>
      <div className={styles.archiveHead}>
        <p className={styles.lede}>
          Most Wanted: every rival face riding against {FACTION_SHORT[me.faction]}. Read-only intel. Study them before you meet them at high noon.
        </p>
        <div className={styles.archiveTools}>
          <div className={`${f.searchBox} ${styles.archiveSearch}`}>
            <SearchIcon size={16} />
            <input
              className={f.input}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or alias"
              aria-label="Search the archive"
            />
          </div>
          <div className={styles.segmented} role="group" aria-label="Filter by faction">
            {(['all', ...enemyFactions] as const).map((option) => (
              <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)}>
                {option === 'all' ? 'All rivals' : FACTION_SHORT[option]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {shown.length ? (
        <ul className={styles.archiveGrid} data-deal>
          {shown.map((character) => {
            const theme = themeFromSlug(character.faction?.slug ?? '');
            return (
              <li key={character.slug}>
                <button type="button" data-tilt="11" className={styles.wanted} data-faction={theme} onClick={() => setOpen(character)}>
                  <span data-glare aria-hidden="true" />
                  <span className={styles.wantedLabel}>Wanted</span>
                  <span className={styles.wantedFrame} data-pop>
                    <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} loading="lazy" />
                  </span>
                  <span className={styles.wantedName}>{character.name}</span>
                  <span className={styles.wantedAlias}>“{character.title}”</span>
                  <span className={styles.wantedMeta}>
                    <FactionBadge faction={theme} />
                    <Stars value={notoriety(character.slug)} />
                  </span>
                  <span className={styles.wantedBio}>{character.lore}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="No dossiers match" message="Try another name or clear the faction filter." />
      )}

      <Dialog
        open={Boolean(open)}
        onClose={() => setOpen(null)}
        eyebrow={open ? `Intel · ${FACTION_SHORT[themeFromSlug(open.faction?.slug ?? '')]}` : undefined}
        title={open?.name ?? ''}
      >
        {open ? (
          <div className={styles.dossier}>
            <img src={open.portrait.src} alt={open.portrait.alt} width={open.portrait.width} height={open.portrait.height} className={styles.dossierImage} />
            <div className={f.stackSm}>
              <p className={styles.wantedAlias}>“{open.title}”</p>
              <div className={f.row}>
                <FactionBadge faction={themeFromSlug(open.faction?.slug ?? '')} />
                <Stars value={notoriety(open.slug)} />
              </div>
              <p className={f.muted}>{open.lore}</p>
              {open.background ? <p className={f.muted}>{open.background}</p> : null}
              <p className={f.fine}>Archive entries are read-only. No contact details are kept here.</p>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
