'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useState } from 'react';
import { Avatar, EmptyState, FactionBadge, RankBadge, VerifiedBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Dialog } from '@/components/ui/Dialog';
import { SearchIcon } from '@/components/ui/Icons';
import { FACTION_ORDER, FACTION_SHORT, themeFromSlug } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { api } from '@/lib/api';
import { formatCredits } from '@/lib/format';
import type { Character, FactionTheme, Intel, IntelPlayer } from '@/lib/types';
import styles from './Profile.module.css';

const RANK_WEIGHT = ['GREENHORN', 'DRIFTER', 'OUTLAW', 'GUNSLINGER', 'LEGEND'];

/** Notoriety 1–5: how many of the Most Wanted ride under this face, weighted by their rank. */
function notoriety(slug: string, wanted: IntelPlayer[]) {
  const riders = wanted.filter((p) => p.character?.slug === slug);
  const weight = riders.reduce((sum, p) => sum + RANK_WEIGHT.indexOf(p.rank) + 1, 0);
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
  const { me, token } = useFrontier();
  const [intel, setIntel] = useState<Intel | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<FactionTheme | 'all'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Character | null>(null);

  // Reloads when the faction changes (after a pardon the rivals are different).
  useEffect(() => {
    let cancelled = false;
    api
      .intel(token)
      .then((next) => {
        if (!cancelled) setIntel(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token, me.faction]);

  if (!intel) {
    return failed ? (
      <EmptyState title="The archive is shut" message="The dossiers could not be fetched. Try again in a moment." />
    ) : (
      <EmptyState title="Opening the archive…" message="Fetching the dossiers." />
    );
  }

  const wanted = intel.mostWanted;
  const enemyFactions = FACTION_ORDER.filter((t) => t !== me.faction);
  // The server sends only rival factions, so nothing here can be the player's own.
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

      {wanted.length ? (
        <section className={`${f.panel} ${f.stackSm}`} aria-labelledby="most-wanted-title">
          <p className={f.eyebrow}>Ranked by renown</p>
          <h3 id="most-wanted-title" className={f.panelTitle}>
            Most Wanted
          </h3>
          <ol className={f.stackSm}>
            {wanted.map((player, index) => {
              const theme = themeFromSlug(player.faction?.slug ?? '');
              const name = player.username ?? 'Unnamed drifter';
              return (
                <li key={`${name}-${index}`} className={f.spread} data-faction={theme}>
                  <span className={f.row}>
                    <strong>#{index + 1}</strong>
                    <Avatar slug={player.character?.slug ?? ''} faction={theme} name={name} size={32} />
                    <span>{name}</span>
                    {player.verified ? <VerifiedBadge label={false} /> : null}
                  </span>
                  <span className={f.row}>
                    <RankBadge rank={player.rank} />
                    <FactionBadge faction={theme} compact />
                    <span className={f.fine}>{formatCredits(player.renown)} renown</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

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
                    <Stars value={notoriety(character.slug, wanted)} />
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
                <Stars value={notoriety(open.slug, wanted)} />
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
