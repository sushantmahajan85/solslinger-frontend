'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useState } from 'react';
import { Avatar, CountdownRing, FactionBadge, RankBadge, VerifiedBadge } from '@/components/frontier/ui';
import { CheckIcon, CopyIcon } from '@/components/ui/Icons';
import { FACTION_NAME, MEDALS, RANK_LABEL } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatCredits, shortAddress } from '@/lib/format';
import styles from './Profile.module.css';

const usd = (value: number) => `$${value.toFixed(2)}`;

export function ProfileHeader({ onOpenPosse }: { onOpenPosse: () => void }) {
  const { me, lifetimeAc, acBalance, slingerUsd, posseOwned, state, medalProgress, profile } = useFrontier();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(me.walletAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked: the full address is still selectable in the title attribute.
    }
  };

  const checklist = [
    { label: 'Wallet signed in', done: true },
    { label: 'Username claimed', done: Boolean(profile.username) },
    { label: 'Faction sworn', done: Boolean(profile.factionLockedAt) },
    { label: 'Character equipped', done: Boolean(me.characterSlug) },
    { label: 'Posse Pass verified', done: posseOwned },
    { label: 'First duel series won', done: state.seriesWins > 0 },
    { label: 'First medal unlocked', done: MEDALS.some((m) => medalProgress[m.id] >= m.goal) },
  ];
  const complete = checklist.filter((c) => c.done).length;
  const character = me.character;

  return (
    <section className={styles.hero} data-faction={me.faction} aria-labelledby="passport-name">
      <div className={styles.heroArt} aria-hidden="true">
        {character ? <img src={character.portrait.src} alt="" width={character.portrait.width} height={character.portrait.height} /> : null}
      </div>

      <div className={styles.portrait} data-tilt="14">
        <span data-glare aria-hidden="true" />
        {character ? (
          <img src={character.portrait.src} alt={character.portrait.alt} width={character.portrait.width} height={character.portrait.height} />
        ) : (
          <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={120} />
        )}
        <span className={styles.portraitTag}>{FACTION_NAME[me.faction]}</span>
      </div>

      <div className={styles.heroBody}>
        <div className={styles.heroNameRow}>
          <h2 id="passport-name" className={styles.heroName}>
            {me.username}
          </h2>
          {posseOwned ? <VerifiedBadge /> : null}
        </div>
        {character ? (
          <p className={styles.heroCharacter}>
            Riding as <strong>{character.name}</strong> · {character.title}
          </p>
        ) : null}

        <div className={styles.badgeRow}>
          <FactionBadge faction={me.faction} />
          <RankBadge rank={me.rank} />
          <button type="button" className={styles.address} onClick={() => void copy()} title={me.walletAddress}>
            <span className={styles.mono}>{shortAddress(me.walletAddress, 6)}</span>
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            <span className="visually-hidden">{copied ? 'Address copied' : 'Copy wallet address'}</span>
          </button>
          <span className={styles.copied} aria-live="polite">
            {copied ? 'Copied' : ''}
          </span>
        </div>

        <dl className={styles.heroStats}>
          <div>
            <dt>Rank</dt>
            <dd>{RANK_LABEL[me.rank]}</dd>
          </div>
          <div>
            <dt>Lifetime Alpha Credits</dt>
            <dd>{formatCredits(lifetimeAc)}</dd>
          </div>
          <div>
            <dt>Balance</dt>
            <dd>{formatCredits(acBalance)} AC</dd>
          </div>
          <div>
            <dt>$SLINGER value</dt>
            <dd>{slingerUsd === null ? '—' : usd(slingerUsd)}</dd>
          </div>
          <div>
            <dt>Verification</dt>
            <dd className={posseOwned ? styles.goodText : undefined}>{posseOwned ? 'Verified' : 'Unverified'}</dd>
          </div>
          <div>
            <dt>Posse Pass</dt>
            <dd>
              {posseOwned ? (
                'Owned'
              ) : (
                <button type="button" className={styles.inlineLink} onClick={onOpenPosse}>
                  Not owned · Get it
                </button>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className={styles.passportProgress}>
        <CountdownRing ratio={complete / checklist.length} size={88}>
          <span className={styles.ringText}>
            {complete}/{checklist.length}
          </span>
        </CountdownRing>
        <div>
          <p className={styles.progressTitle}>Passport progress</p>
          <ul className={styles.checklist}>
            {checklist.map((item) => (
              <li key={item.label} data-done={item.done}>
                <span className={styles.checkMark} aria-hidden="true">
                  {item.done ? <CheckIcon size={10} strokeWidth={3} /> : null}
                </span>
                {item.label}
                <span className="visually-hidden">{item.done ? ' (done)' : ' (to do)'}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
