'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { FactionBadge, PageHeader, Sheet, frontierStyles as f } from '@/components/frontier/ui';
import { ClockIcon, FlagIcon, TrophyIcon, UsersIcon } from '@/components/ui/Icons';
import { FACTION_NAME, FACTION_ORDER, FACTION_SHORT, PARDON, SWEEP, TERRITORIES, type TerritoryId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatAgo, msUntilEasternMidnight, useNow } from '@/lib/frontier/hooks';
import { TERRITORY_STATE, type MockTerritory } from '@/lib/frontier/mock';
import { formatCountdown } from '@/lib/format';
import type { FactionTheme } from '@/lib/types';
import styles from './Conquest.module.css';

/* ---------------------------------------------------------------- Map geometry (viewBox 1000 × 640) */

const SHAPES: Record<TerritoryId, { d: string; label: [number, number] }> = {
  'broken-arrow': { d: 'M40,62 L182,30 L330,52 L346,150 L300,226 L170,242 L58,214 L28,140 Z', label: [185, 132] },
  'raven-hollows': { d: 'M58,214 L170,242 L300,226 L322,332 L292,470 L160,522 L48,456 L28,330 Z', label: [175, 372] },
  'vance-line': { d: 'M330,52 L480,72 L640,60 L656,160 L620,252 L470,266 L346,252 L300,226 L346,150 Z', label: [488, 162] },
  'iron-vault': { d: 'M640,60 L800,34 L962,72 L972,210 L932,300 L780,302 L656,282 L620,252 L656,160 Z', label: [805, 172] },
  widows: { d: 'M300,226 L346,252 L470,266 L620,252 L656,282 L632,402 L560,500 L420,522 L292,470 L322,332 Z', label: [470, 386] },
  ashwater: { d: 'M656,282 L780,302 L932,300 L962,420 L902,482 L740,472 L632,402 Z', label: [800, 388] },
  badlands: { d: 'M292,470 L420,522 L560,500 L632,402 L740,472 L902,482 L962,562 L862,616 L560,622 L330,602 L160,522 Z', label: [610, 562] },
};

const stateOf = (id: TerritoryId) => TERRITORY_STATE.find((t) => t.id === id)!;
const configOf = (id: TerritoryId) => TERRITORIES.find((t) => t.id === id)!;

function leader(control: MockTerritory['control']): FactionTheme {
  return (Object.entries(control) as [FactionTheme, number][]).sort((a, b) => b[1] - a[1])[0][0];
}

const subscribeWide = (cb: () => void) => {
  const media = window.matchMedia('(min-width: 1100px)');
  media.addEventListener('change', cb);
  return () => media.removeEventListener('change', cb);
};

function useIsWide() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia('(min-width: 1100px)').matches,
    () => true,
  );
}

/* ---------------------------------------------------------------- Map */

function ConquestMap({ selected, onSelect }: { selected: TerritoryId | null; onSelect: (id: TerritoryId) => void }) {
  const { me } = useFrontier();
  return (
    <div className={styles.mapFrame} data-tilt="5">
      <span data-glare aria-hidden="true" />
      <div className={styles.mapTable}>
      <svg viewBox="0 0 1000 640" className={styles.map} role="group" aria-label="The Bleeding Banks Territories: seven sectors">
        <defs>
          <pattern id="contested" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="14" height="14" fill="transparent" />
            <line x1="0" y1="0" x2="0" y2="14" stroke="rgba(255,255,255,0.16)" strokeWidth="5" />
          </pattern>
          <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
            <stop offset="60%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.6)" />
          </radialGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="1000" height="640" className={styles.mapGround} />
        {/* Survey grid */}
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`v${i}`} x1={(i + 1) * 100} y1="0" x2={(i + 1) * 100} y2="640" className={styles.mapGrid} />
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <line key={`h${i}`} x1="0" y1={(i + 1) * 100} x2="1000" y2={(i + 1) * 100} className={styles.mapGrid} />
        ))}

        {TERRITORIES.map((territory) => {
          const live = stateOf(territory.id);
          const owner = leader(live.control);
          const contested = territory.home === null;
          const isSelected = selected === territory.id;
          const strength = live.control[owner];
          return (
            <g
              key={territory.id}
              className={styles.region}
              data-faction={owner}
              data-selected={isSelected}
              data-contested={contested}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${territory.name}. ${contested ? 'Contested' : 'Home base'}, ${FACTION_SHORT[owner]} ${Math.round(strength * 100)}% control, ${live.activePlayers} active players.`}
              onClick={() => onSelect(territory.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(territory.id);
                }
              }}
            >
              {[9, 6, 3].map((depth) => (
                <path key={depth} d={SHAPES[territory.id].d} className={styles.regionSide} transform={`translate(0 ${depth})`} />
              ))}
              <path d={SHAPES[territory.id].d} className={styles.regionFill} style={{ fillOpacity: 0.18 + strength * 0.45 }} />
              {contested ? <path d={SHAPES[territory.id].d} fill="url(#contested)" className={styles.regionHatch} /> : null}
              <path d={SHAPES[territory.id].d} className={styles.regionEdge} />
            </g>
          );
        })}

        {/* River and the Vance Line railroad */}
        <path d="M0,300 C120,280 210,330 300,300 S470,340 560,330 S760,350 1000,330" className={styles.river} />
        <path d="M330,150 L470,170 L620,150 L780,170" className={styles.rail} />
        <path d="M330,150 L470,170 L620,150 L780,170" className={styles.railTies} />

        {TERRITORIES.map((territory) => {
          const live = stateOf(territory.id);
          const [x, y] = SHAPES[territory.id].label;
          const owner = leader(live.control);
          const mine = owner === me.faction;
          return (
            <g key={`label-${territory.id}`} className={styles.label} data-selected={selected === territory.id} aria-hidden="true">
              {territory.home ? <circle cx={x} cy={y - 26} r="16" className={styles.beacon} data-faction={territory.home} /> : null}
              {territory.home ? (
                <path d={`M${x},${y - 44} l6,12 13,2 -9.5,9 2.5,13 -12,-6.5 -12,6.5 2.5,-13 -9.5,-9 13,-2 z`} className={styles.hq} data-faction={territory.home} />
              ) : null}
              <text x={x} y={y} className={styles.labelName}>
                {territory.short}
              </text>
              <text x={x} y={y + 20} className={styles.labelMeta} data-faction={owner}>
                {FACTION_SHORT[owner]} {Math.round(live.control[owner] * 100)}%{mine ? ' · yours' : ''}
              </text>
              <text x={x} y={y + 37} className={styles.labelSub}>
                {live.activePlayers} active · {live.status}
              </text>
            </g>
          );
        })}

        <g className={styles.compass} transform="translate(940,590)" aria-hidden="true">
          <circle r="26" />
          <path d="M0,-22 L5,0 L0,22 L-5,0 Z" />
          <text y="-30">N</text>
        </g>
        <rect width="1000" height="640" fill="url(#vignette)" pointerEvents="none" />
      </svg>

      <div className={styles.fog} aria-hidden="true" />
      </div>

      <ul className={styles.legend} aria-label="Map legend">
        {FACTION_ORDER.map((t) => (
          <li key={t} data-faction={t}>
            <span className={styles.legendSwatch} /> {FACTION_NAME[t]}
          </li>
        ))}
        <li>
          <span className={`${styles.legendSwatch} ${styles.legendContested}`} /> Contested sector
        </li>
        <li>
          <span className={styles.legendStar}>★</span> Home base
        </li>
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- Details */

function TerritoryDetails({ id, now }: { id: TerritoryId; now: number | null }) {
  const territory = configOf(id);
  const live = stateOf(id);
  const owner = leader(live.control);
  const quorum = live.activePlayers >= SWEEP.minActivePlayers;
  return (
    <div className={styles.details} data-faction={owner}>
      <div className={f.row}>
        <span className={`${f.chip} ${territory.home ? f.chipGold : ''}`}>{territory.type}</span>
        <span className={styles.statusTag} data-status={live.status}>
          {live.status}
        </span>
      </div>
      <dl className={f.stats}>
        <div className={f.stat}>
          <dt>Controlled by</dt>
          <dd className={styles.small}>{FACTION_SHORT[owner]}</dd>
        </div>
        <div className={f.stat}>
          <dt>Control</dt>
          <dd>{Math.round(live.control[owner] * 100)}%</dd>
        </div>
        <div className={f.stat}>
          <dt>Active players</dt>
          <dd>{live.activePlayers}</dd>
        </div>
      </dl>
      {!quorum ? (
        <p className={f.warning}>
          Only {live.activePlayers} active grinders. Sector control needs at least {SWEEP.minActivePlayers}, so this sector will not change hands at the next sweep.
        </p>
      ) : null}

      <section className={f.stackSm} aria-label="Faction influence">
        <p className={f.fieldLabel}>Faction influence</p>
        {(Object.entries(live.control) as [FactionTheme, number][])
          .sort((a, b) => b[1] - a[1])
          .map(([theme, value]) => (
            <div key={theme} className={styles.influence} data-faction={theme}>
              <span className={styles.influenceName}>{FACTION_SHORT[theme]}</span>
              <span className={styles.influenceTrack}>
                <span style={{ width: `${value * 100}%` }} />
              </span>
              <span className={styles.influenceValue}>{Math.round(value * 100)}%</span>
            </div>
          ))}
      </section>

      <section className={f.stackSm} aria-label="Recent activity">
        <p className={f.fieldLabel}>Recent activity</p>
        <ul className={styles.activity}>
          {live.activity.map((item) => (
            <li key={item.text}>
              <span>{item.text}</span>
              <time className={f.fine}>{now ? formatAgo(item.minutesAgo * 60_000) : ''}</time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Midnight Ledger Sweep */

function LedgerSweep({ now }: { now: number | null }) {
  const { state } = useFrontier();
  // Illustrative projection from today's map: average influence per faction, then the sweep modifiers.
  const factions = FACTION_ORDER.map((theme) => {
    const held = TERRITORY_STATE.filter((t) => leader(t.control) === theme).length;
    const influence = TERRITORY_STATE.reduce((sum, t) => sum + t.control[theme], 0) / TERRITORY_STATE.length;
    const hegemony = Math.max(0, held - 1) * SWEEP.hegemonyTax;
    const rally = held === 1 ? SWEEP.underdogRally : 0;
    return { theme, held, influence, hegemony, rally, projected: influence * (1 - hegemony + rally) };
  });
  const max = Math.max(...factions.map((x) => Math.max(x.influence, x.projected)));
  const pardon = state.pardon ?? { from: 'outlaws' as FactionTheme, to: 'gamblers' as FactionTheme };

  return (
    <section className={f.stack} aria-labelledby="sweep-title">
      <div className={f.spread}>
        <div className={f.stackSm}>
          <p className={f.eyebrow}>Daily territory calculation</p>
          <h2 id="sweep-title" className={f.panelTitle}>
            The Midnight Ledger Sweep
          </h2>
        </div>
        <span className={`${f.chip} ${f.chipGold}`}>
          <ClockIcon size={12} /> Next sweep in <strong className={f.mono}>{now ? formatCountdown(msUntilEasternMidnight(now)) : '--:--:--'}</strong>
        </span>
      </div>

      <div className={styles.sweepRules} data-rise>
        <article data-lit data-tilt="8" className={f.panel}>
          <UsersIcon size={20} />
          <h3 className={f.panelSubtitle}>Sector Control</h3>
          <p className={f.muted}>
            Average points per active grinder in the sector. A sector needs at least <strong>{SWEEP.minActivePlayers} active players</strong> to count.
          </p>
        </article>
        <article data-lit data-tilt="8" className={f.panel}>
          <FlagIcon size={20} />
          <h3 className={f.panelSubtitle}>Hegemony Tax</h3>
          <p className={f.muted}>
            <strong>−{SWEEP.hegemonyTax * 100}%</strong> for each extra territory a faction holds. Empires get heavy.
          </p>
        </article>
        <article data-lit data-tilt="8" className={f.panel}>
          <TrophyIcon size={20} />
          <h3 className={f.panelSubtitle}>Underdog Rally</h3>
          <p className={f.muted}>
            <strong>+{SWEEP.underdogRally * 100}%</strong> when a faction is down to a single sector.
          </p>
        </article>
        <article data-lit data-tilt="8" className={`${f.panel} ${styles.traitorCard}`}>
          <span className={styles.stolenMark} aria-hidden="true">
            Stolen Intel
          </span>
          <h3 className={f.panelSubtitle}>Traitor Penalty</h3>
          <p className={f.muted}>
            A $5 Syndicate Pardon removes <strong>{PARDON.traitorRemove * 100}%</strong> of the old faction&apos;s sector control and adds{' '}
            <strong>{PARDON.traitorAdd * 100}%</strong> to the new one, labelled “Stolen Intel”.
          </p>
        </article>
      </div>

      <div className={f.grid2} data-rise>
        <section data-lit className={f.panel} aria-labelledby="projection-title">
          <h3 id="projection-title" className={f.panelSubtitle}>
            Tonight&apos;s projection
          </h3>
          <p className={f.fine}>Average influence across the seven sectors, before and after the Hegemony Tax and Underdog Rally.</p>
          <ul className={styles.projection}>
            {factions.map((x) => (
              <li key={x.theme} data-faction={x.theme}>
                <div className={f.spread}>
                  <FactionBadge faction={x.theme} />
                  <span className={f.fine}>
                    {x.held} {x.held === 1 ? 'sector' : 'sectors'}
                    {x.hegemony ? ` · −${Math.round(x.hegemony * 100)}% hegemony` : ''}
                    {x.rally ? ` · +${x.rally * 100}% rally` : ''}
                  </span>
                </div>
                <div className={styles.projBars}>
                  <span className={styles.projBefore} style={{ width: `${(x.influence / max) * 100}%` }}>
                    <span>{(x.influence * 100).toFixed(1)}</span>
                  </span>
                  <span className={styles.projAfter} style={{ width: `${(x.projected / max) * 100}%` }}>
                    <span>{(x.projected * 100).toFixed(1)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.projKey}>
            <span className={styles.projBefore} /> Before sweep <span className={styles.projAfter} /> After sweep
          </p>
        </section>

        <section data-lit className={f.panel} aria-labelledby="traitor-title">
          <h3 id="traitor-title" className={f.panelSubtitle}>
            Traitor Penalty in motion
          </h3>
          <p className={f.fine}>
            {state.pardon
              ? `Your pardon: ${FACTION_NAME[pardon.from]} → ${FACTION_NAME[pardon.to]}.`
              : `Example: a pardon from ${FACTION_NAME[pardon.from]} to ${FACTION_NAME[pardon.to]}.`}
          </p>
          <div className={styles.traitorFlow}>
            <div data-faction={pardon.from}>
              <span className={styles.flowName}>{FACTION_SHORT[pardon.from]}</span>
              <span className={styles.flowDelta} data-dir="down">
                −{PARDON.traitorRemove * 100}%
              </span>
            </div>
            <div className={styles.flowArrow} aria-hidden="true">
              <span>Stolen Intel</span>
            </div>
            <div data-faction={pardon.to}>
              <span className={styles.flowName}>{FACTION_SHORT[pardon.to]}</span>
              <span className={styles.flowDelta} data-dir="up">
                +{PARDON.traitorAdd * 100}%
              </span>
            </div>
          </div>
          <p className={f.fine}>The other {(PARDON.traitorRemove - PARDON.traitorAdd) * 100}% is simply lost to the frontier.</p>
        </section>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Screen */

export function TerritoriesScreen() {
  const now = useNow(1000);
  const wide = useIsWide();
  const [selected, setSelected] = useState<TerritoryId | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const shown = selected ?? 'vance-line';

  const select = (id: TerritoryId) => {
    setSelected(id);
    if (!wide) setSheetOpen(true);
  };

  return (
    <div className={f.stack}>
      <PageHeader
        eyebrow="Module 5 · Seven-Territory Conquest"
        title="The Conquest Map"
        description="Seven sectors of The Bleeding Banks Territories. Three home bases, four contested grounds, redrawn every midnight by the ledger."
        actions={
          <Link href="/leaderboard" className={styles.headerLink}>
            <TrophyIcon size={16} /> Daily leaderboard
          </Link>
        }
      />

      <div className={styles.mapLayout}>
        <ConquestMap selected={selected} onSelect={select} />
        {wide ? (
          <aside data-lit className={`${f.panel} ${styles.sidePanel}`} aria-live="polite" aria-labelledby="territory-title">
            <p className={f.eyebrow}>{selected ? 'Territory details' : 'Select a sector on the map'}</p>
            <h2 id="territory-title" className={f.panelTitle}>
              {configOf(shown).name}
            </h2>
            <TerritoryDetails id={shown} now={now} />
          </aside>
        ) : null}
      </div>

      {!wide ? (
        <Sheet open={sheetOpen && Boolean(selected)} onClose={() => setSheetOpen(false)} eyebrow="Territory details" title={selected ? configOf(selected).name : ''}>
          {selected ? <TerritoryDetails id={selected} now={now} /> : null}
        </Sheet>
      ) : null}

      <LedgerSweep now={now} />
    </div>
  );
}
