'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Character, Faction, Rank } from '@/lib/types';
import { RANK_ORDER, RANK_PATHS, type RankPathId } from './config';

/* ---------------------------------------------------------------- Character catalog */

export interface CharacterCatalog {
  factions: Faction[];
  characters: Character[];
  bySlug: Map<string, Character>;
}

let catalogPromise: Promise<CharacterCatalog> | null = null;

/** Loaded once per page session and shared by every avatar, archive and bounty card. */
function loadCatalog() {
  catalogPromise ??= api
    .factions()
    .then(async ({ factions }) => {
      const lists = await Promise.all(factions.map((f) => api.factionCharacters(f.slug).then((r) => r.characters)));
      const characters = lists.flat();
      return { factions, characters, bySlug: new Map(characters.map((c) => [c.slug, c])) };
    })
    .catch((err: unknown) => {
      catalogPromise = null;
      throw err;
    });
  return catalogPromise;
}

export function useCharacterCatalog() {
  const [catalog, setCatalog] = useState<CharacterCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadCatalog()
      .then((next) => {
        if (!cancelled) setCatalog(next);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return { catalog, error };
}

/* ---------------------------------------------------------------- Clock */

/** Current time, ticking every `intervalMs`. Null until mounted, so server and client render alike. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}

/** Milliseconds until the next 00:00 UTC (the Midnight Ledger Sweep and the bounty reset). */
export const msUntilUtcMidnight = (now: number) => {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime() - now;
};

export const utcDayKey = (now: number) => new Date(now).toISOString().slice(0, 10);

/** "4m ago", "2h ago" */
export function formatAgo(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

/** "14m 05s" / "1h 12m" */
export function formatShortDuration(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

/* ---------------------------------------------------------------- Ranks */

export interface PathProgress {
  path: RankPathId;
  value: number;
  rank: Rank;
  next: Rank | null;
  nextThreshold: number | null;
  remaining: number;
  /** 0–1 progress from the current rank's threshold to the next one. */
  ratio: number;
}

export function pathProgress(path: RankPathId, value: number): PathProgress {
  const thresholds = RANK_PATHS[path].thresholds;
  let index = 0;
  RANK_ORDER.forEach((rank, i) => {
    if (value >= thresholds[rank]) index = i;
  });
  const rank = RANK_ORDER[index];
  const next = RANK_ORDER[index + 1] ?? null;
  const floor = thresholds[rank];
  const ceiling = next ? thresholds[next] : null;
  return {
    path,
    value,
    rank,
    next,
    nextThreshold: ceiling,
    remaining: ceiling === null ? 0 : Math.max(0, ceiling - value),
    ratio: ceiling === null ? 1 : Math.min(1, (value - floor) / (ceiling - floor)),
  };
}

export const higherRank = (a: Rank, b: Rank) => (RANK_ORDER.indexOf(a) >= RANK_ORDER.indexOf(b) ? a : b);

/* ---------------------------------------------------------------- Storage */

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode); prototype state then lasts for the visit only.
  }
}

export const randomBetween = ([min, max]: readonly [number, number]) => min + Math.random() * (max - min);
