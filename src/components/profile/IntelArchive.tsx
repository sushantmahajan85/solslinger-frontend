'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useState } from 'react';
import { EmptyState, FactionBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Dialog } from '@/components/ui/Dialog';
import { SearchIcon } from '@/components/ui/Icons';
import { FACTION_ORDER, FACTION_SHORT, themeFromSlug } from '@/lib/frontier/config';
import { api } from '@/lib/api';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import type { Character, FactionTheme, Intel } from '@/lib/types';
import styles from './Profile.module.css';

export function IntelArchive() {
  const { me, token } = useFrontier();
  // The rival cards come from the server, which knows which faction is the player's own (it changes after a pardon).
  const [intel, setIntel] = useState<Intel | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<FactionTheme | 'all'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Character | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .intel(token)
      .then((next) => {
        if (cancelled) return;
        setIntel(next);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [token, me.faction]);

  if (failed) return <EmptyState title="The archive is locked" message="The dossiers could not be read. Try again in a moment." />;
  if (!intel) return <EmptyState title="Opening the archive…" message="Fetching the dossiers." />;

  const enemyFactions = FACTION_ORDER.filter((t) => t !== me.faction);
  const enemies = intel.factions.flatMap((faction) => faction.characters);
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
