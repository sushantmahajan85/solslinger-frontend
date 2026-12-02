'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { CheckIcon, CloseIcon, LockIcon } from '@/components/ui/Icons';
import { FACTION_SHORT, MEDALS, RANK_LABEL, type MedalId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import type { FactionTheme, Rank } from '@/lib/types';
import styles from './Frontier.module.css';

/* ---------------------------------------------------------------- Identity */

export function Avatar({
  slug,
  faction,
  name,
  size = 40,
  large = false,
  className,
}: {
  slug: string;
  faction: FactionTheme;
  name: string;
  size?: number;
  /** Use the full-size portrait (profile headers, peeks). */
  large?: boolean;
  className?: string;
}) {
  const character = useFrontier().characterBySlug(slug);
  const initials = name
    .replace(/[^A-Za-z ]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={[styles.avatar, className].filter(Boolean).join(' ')}
      data-faction={faction}
      style={{ width: size, height: size }}
    >
      {character ? (
        <img
          src={large ? character.portrait.src : character.portrait.srcSmall}
          alt=""
          width={character.portrait.width}
          height={character.portrait.height}
          loading="lazy"
        />
      ) : (
        <span className={styles.initials} style={{ fontSize: Math.max(11, size * 0.34) }}>
          {initials || '?'}
        </span>
      )}
    </span>
  );
}

export function FactionBadge({ faction, compact = false }: { faction: FactionTheme; compact?: boolean }) {
  return (
    <span className={styles.factionBadge} data-faction={faction}>
      <span className={styles.factionPip} aria-hidden="true" />
      {compact ? FACTION_SHORT[faction].split(' ')[0] : FACTION_SHORT[faction]}
    </span>
  );
}

export function RankBadge({ rank }: { rank: Rank }) {
  return (
    <span className={styles.rankBadge} data-rank={rank}>
      <span className={styles.rankDiamond} aria-hidden="true" />
      {RANK_LABEL[rank]}
    </span>
  );
}

export function VerifiedBadge({ label = true }: { label?: boolean }) {
  return (
    <span className={styles.verified} title="Verified Posse Pass holder">
      <CheckIcon size={11} strokeWidth={3} />
      {label ? <span>Verified</span> : <span className="visually-hidden">Verified</span>}
    </span>
  );
}

export function YellowBelly() {
  return (
    <span className={styles.yellowBelly} title="Ducked a Blood Debt: -15% daily Renown for 24 hours.">
      <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
        <path d="M13 2C7 2 3 6 3 12l-1 2 2-1c6 0 10-4 10-10z" fill="currentColor" />
      </svg>
      Yellow-Belly
    </span>
  );
}

/** Username with the verified seal and, while it lasts, the Yellow-Belly mark. */
export function PlayerName({ name, verified, yellowBellyUntil, now }: { name: string; verified?: boolean; yellowBellyUntil?: number; now?: number | null }) {
  return (
    <span className={styles.playerName}>
      <span className={styles.playerNameText}>{name}</span>
      {verified ? <VerifiedBadge label={false} /> : null}
      {yellowBellyUntil && now && yellowBellyUntil > now ? <YellowBelly /> : null}
    </span>
  );
}

/* ---------------------------------------------------------------- Progress */

export function ProgressBar({ value, label, tone = 'gold' }: { value: number; label: string; tone?: 'gold' | 'faction' | 'success' }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      className={styles.progress}
      data-tone={tone}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Circular countdown; `ratio` is the share of time remaining. */
export function CountdownRing({ ratio, size = 72, children }: { ratio: number; size?: number; children?: React.ReactNode }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className={styles.ring} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} className={styles.ringTrack} />
        <circle
          cx="50"
          cy="50"
          r={radius}
          className={styles.ringValue}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, ratio)))}
        />
      </svg>
      <span className={styles.ringLabel}>{children}</span>
    </span>
  );
}

/* ---------------------------------------------------------------- Layout */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  compact,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`${styles.pageHeader} ${compact ? styles.pageHeaderCompact : ''}`}>
      <div className={styles.pageHeading}>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1 className={styles.pageTitle}>{title}</h1>
        {description ? <p className={styles.pageDescription}>{description}</p> : null}
      </div>
      {actions ? <div className={styles.pageActions}>{actions}</div> : null}
    </div>
  );
}

export interface TabDef<T extends string> {
  id: T;
  label: string;
  /** Shorter label used on narrow screens. */
  shortLabel?: string;
  count?: number;
}

/** Accessible tab strip. Render the panel with `tabPanelProps(id)`. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  idBase,
  compact,
  className,
}: {
  tabs: TabDef<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  idBase: string;
  compact?: boolean;
  className?: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const move = (delta: number) => {
    const index = tabs.findIndex((t) => t.id === value);
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`${styles.tabs} ${compact ? styles.tabsCompact : ''} ${className ?? ''}`}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'ArrowLeft') move(-1);
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          ref={(el) => {
            refs.current[tab.id] = el;
          }}
          type="button"
          role="tab"
          id={`${idBase}-tab-${tab.id}`}
          aria-selected={value === tab.id}
          aria-controls={`${idBase}-panel`}
          tabIndex={value === tab.id ? 0 : -1}
          onClick={() => onChange(tab.id)}
        >
          <span className={styles.tabFull}>{tab.label}</span>
          {tab.shortLabel ? <span className={styles.tabShort}>{tab.shortLabel}</span> : null}
          {tab.count !== undefined ? <span className={styles.tabCount}>{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export const tabPanelProps = (idBase: string, value: string) => ({
  role: 'tabpanel' as const,
  id: `${idBase}-panel`,
  'aria-labelledby': `${idBase}-tab-${value}`,
  className: styles.tabPanel,
});

/** Side panel on desktop, bottom sheet on phones. Pass `side` to keep a right drawer on phones too. */
export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  side = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`${styles.sheet} ${side ? styles.sheetSide : ''}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      {open ? (
        <div className={styles.sheetPanel}>
          <span className={styles.sheetGrip} aria-hidden="true" />
          <header className={styles.sheetHead}>
            <div>
              {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
              <h2 id={titleId} className={styles.sheetTitle}>
                {title}
              </h2>
            </div>
            <button type="button" className={styles.iconSquare} aria-label="Close" onClick={onClose}>
              <CloseIcon size={18} />
            </button>
          </header>
          <div className={styles.sheetBody}>{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  eyebrow,
  children,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  eyebrow?: string;
  children?: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      eyebrow={eyebrow}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'secondary' : 'primary'} onClick={onConfirm} className={danger ? styles.dangerButton : undefined}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

/* ---------------------------------------------------------------- Medals */

const MEDAL_GLYPH: Record<MedalId, React.ReactNode> = {
  // Fist / knuckle star
  'cold-cocked': <path d="M32 16l4 9 10 1-7.5 6.5L41 43l-9-5.5L23 43l2.5-10.5L18 26l10-1 4-9z" />,
  // Shield
  untouchable: <path d="M32 15l13 5v10c0 9-6 15-13 18-7-3-13-9-13-18V20l13-5z" />,
  // Crossed blades / drop
  'blood-debt': <path d="M32 15c6 8 11 14 11 20a11 11 0 01-22 0c0-6 5-12 11-20z" />,
  // Crosshair
  headhunter: (
    <>
      <circle cx="32" cy="32" r="11" />
      <path d="M32 14v10M32 40v10M14 32h10M40 32h10" />
    </>
  ),
};

export function MedalEmblem({ id, unlocked, size = 64 }: { id: MedalId; unlocked: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={styles.medalSvg} data-unlocked={unlocked} aria-hidden="true">
      <polygon points="32,3 57,17 57,47 32,61 7,47 7,17" className={styles.medalPlate} />
      <polygon points="32,8 52,19.5 52,44.5 32,56 12,44.5 12,19.5" className={styles.medalInner} />
      <g className={styles.medalGlyph}>{MEDAL_GLYPH[id]}</g>
    </svg>
  );
}

export function MedalGrid() {
  const { medalProgress } = useFrontier();
  return (
    <ul className={styles.medals} data-rise>
      {MEDALS.map((medal) => {
        const progress = medalProgress[medal.id];
        const unlocked = progress >= medal.goal;
        return (
          <li key={medal.id} data-tilt="7" className={styles.medal} data-unlocked={unlocked}>
            <MedalEmblem id={medal.id} unlocked={unlocked} />
            <div className={styles.medalText}>
              <h3 className={styles.medalName}>{medal.name}</h3>
              <p className={styles.muted}>{medal.requirement}</p>
            </div>
            <div className={styles.medalState}>
              {unlocked ? (
                <span className={styles.unlockedTag}>
                  <CheckIcon size={12} strokeWidth={2.5} /> Unlocked
                </span>
              ) : (
                <span className={styles.lockedTag}>
                  <LockIcon size={12} /> {progress}/{medal.goal}
                </span>
              )}
              {medal.goal > 1 ? <ProgressBar value={progress / medal.goal} label={`${medal.name} progress`} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Empty or not-yet-available state that still says what happens next. */
export function EmptyState({ icon, title, message, action }: { icon?: React.ReactNode; title: string; message?: string; action?: React.ReactNode }) {
  return (
    <div className={styles.empty}>
      {icon ? <span className={styles.emptyIcon}>{icon}</span> : null}
      <p className={styles.emptyTitle}>{title}</p>
      {message ? <p className={styles.muted}>{message}</p> : null}
      {action}
    </div>
  );
}

export { styles as frontierStyles };
export { Select, type SelectOption } from '@/components/ui/Select';
