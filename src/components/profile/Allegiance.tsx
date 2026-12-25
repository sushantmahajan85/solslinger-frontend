'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useState } from 'react';
import { Avatar, EmptyState, FactionBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Pick } from '@/components/payment/Pick';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Checkbox } from '@/components/ui/Field';
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, CheckIcon, LockIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { FACTION_NAME, FACTION_ORDER, FACTION_SLUG, PARDON, PARDON_TERMS, themeFromSlug } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatUsd } from '@/lib/format';
import type { Character, FactionTheme } from '@/lib/types';
import styles from './Profile.module.css';

function PardonDialog({ onClose }: { onClose: () => void }) {
  const { me, characters, priceOf, pay } = useFrontier();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [acknowledged, setAcknowledged] = useState(false);
  const [target, setTarget] = useState<FactionTheme | null>(null);
  const [characterSlug, setCharacterSlug] = useState<string | null>(null);
  const price = priceOf('SYNDICATE_PARDON');
  const options = FACTION_ORDER.filter((theme) => theme !== me.faction);
  const roster = (characters?.characters ?? []).filter((c) => c.faction && themeFromSlug(c.faction.slug) === target);
  const chosen = roster.find((c) => c.slug === characterSlug) ?? null;
  const steps = ['Detach', 'New faction', 'New avatar', 'Confirm'];

  const confirm = () => {
    if (!target || !chosen) return;
    pay('SYNDICATE_PARDON', {
      params: { faction: FACTION_SLUG[target], character: chosen.slug },
      context: (
        <Pick
          label="Riding as"
          media={<img src={chosen.portrait.srcSmall} alt="" width={chosen.portrait.width} height={chosen.portrait.height} />}
          title={chosen.name}
          detail={`${FACTION_NAME[me.faction]} → ${FACTION_NAME[target]}`}
        />
      ),
      // The server has already made the switch: the session's profile (and with it the whole app) is refreshed
      // when the payment settles.
      onSettled: () => {
        toast.show({
          tone: 'success',
          eyebrow: 'Syndicate Pardon',
          title: `You now ride with ${FACTION_NAME[target]}`,
          message: `Next switch possible in ${PARDON.lockDays} days.`,
        });
        onClose();
      },
    });
  };

  const canNext = (step === 0 && acknowledged) || (step === 1 && target) || (step === 2 && chosen);

  return (
    <Dialog
      open
      onClose={onClose}
      eyebrow={`Syndicate Pardon · ${formatUsd(price.usdCents)}`}
      title={steps[step] === 'Confirm' ? 'Confirm the switch' : 'Switch your allegiance'}
      footer={
        <>
          {step > 0 ? (
            <Button variant="ghost" icon={<ArrowLeftIcon size={16} />} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          )}
          {step < 3 ? (
            <Button disabled={!canNext} icon={<ArrowRightIcon size={16} />} iconPosition="end" onClick={() => setStep(step + 1)}>
              Continue
            </Button>
          ) : (
            <Button onClick={confirm}>Pay {formatUsd(price.usdCents)} and switch</Button>
          )}
        </>
      }
    >
      <ol className={styles.stepper} aria-label="Pardon steps">
        {steps.map((label, index) => (
          <li key={label} data-state={index < step ? 'done' : index === step ? 'active' : 'waiting'} aria-current={index === step ? 'step' : undefined}>
            {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className={f.stack}>
          <div className={styles.detachRow} data-faction={me.faction}>
            <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={52} />
            <div>
              <p className={f.fine}>Detaching from</p>
              <p className={styles.detachName}>
                {FACTION_NAME[me.faction]}
                {me.character ? ` · ${me.character.name}` : ''}
              </p>
            </div>
          </div>
          <div className={f.warning} role="note">
            <p className={styles.warningTitle}>
              <AlertIcon size={16} /> Read before you ride out
            </p>
            <ul className={f.ruleList}>
              {PARDON_TERMS.map((term) => (
                <li key={term}>{term}</li>
              ))}
            </ul>
          </div>
          <Checkbox
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            label="I understand the switch is locked for 90 days and triggers a Traitor Penalty."
          />
        </div>
      ) : null}

      {step === 1 ? (
        <fieldset className={styles.choiceGrid}>
          <legend className="visually-hidden">New faction</legend>
          {options.map((theme) => (
            <label key={theme} className={styles.choice} data-faction={theme} data-checked={target === theme}>
              <input
                type="radio"
                name="pardon-faction"
                className="visually-hidden"
                checked={target === theme}
                onChange={() => {
                  setTarget(theme);
                  setCharacterSlug(null);
                }}
              />
              <span className={styles.choiceCrest} aria-hidden="true">
                {FACTION_NAME[theme].replace('The ', '').charAt(0)}
              </span>
              <span className={styles.choiceName}>{FACTION_NAME[theme]}</span>
              {target === theme ? <CheckIcon size={16} /> : null}
            </label>
          ))}
        </fieldset>
      ) : null}

      {step === 2 ? (
        roster.length ? (
          <fieldset className={styles.avatarChoices}>
            <legend className="visually-hidden">New avatar</legend>
            {roster.map((character) => (
              <label key={character.slug} className={styles.avatarChoice} data-checked={characterSlug === character.slug}>
                <input
                  type="radio"
                  name="pardon-character"
                  className="visually-hidden"
                  checked={characterSlug === character.slug}
                  onChange={() => setCharacterSlug(character.slug)}
                />
                <span className={styles.avatarPhoto}>
                  <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} loading="lazy" />
                  {characterSlug === character.slug ? (
                    <span className={styles.avatarCheck} aria-hidden="true">
                      <CheckIcon size={12} strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span className={styles.avatarName}>{character.name}</span>
                {character.title ? <span className={styles.avatarTitle}>{character.title}</span> : null}
              </label>
            ))}
          </fieldset>
        ) : (
          <div className={styles.center}>
            <Spinner size={20} label="Loading characters" />
          </div>
        )
      ) : null}

      {step === 3 && target && chosen ? (
        <div className={f.stack}>
          <div className={styles.compareSwitch}>
            <div data-faction={me.faction}>
              <p className={f.fine}>Old</p>
              <FactionBadge faction={me.faction} />
              <p className={styles.detachName}>{me.character?.name ?? '—'}</p>
            </div>
            <ArrowRightIcon size={20} />
            <div data-faction={target}>
              <p className={f.fine}>New</p>
              <FactionBadge faction={target} />
              <p className={styles.detachName}>{chosen.name}</p>
            </div>
          </div>
          <ul className={f.ruleList}>
            <li>
              <span>
                <strong>Locked for {PARDON.lockDays} days</strong> after you pay.
              </span>
            </li>
            <li>
              <span>Rank, Bullet Chips and items carry over unchanged.</span>
            </li>
            <li>
              <span>
                Traitor Penalty: {FACTION_NAME[me.faction]} −{PARDON.traitorRemove * 100}%, {FACTION_NAME[target]} +{PARDON.traitorAdd * 100}%
                (Stolen Intel).
              </span>
            </li>
          </ul>
          <p className={f.prototype}>Prototype: the switch is recorded on this device. The server-side switch ships with a later module.</p>
        </div>
      ) : null}
    </Dialog>
  );
}

function FactionRoster({ theme, roster, mine, equipped }: { theme: FactionTheme; roster: Character[]; mine: boolean; equipped: string }) {
  const { characters } = useFrontier();
  const faction = characters?.factions.find((item) => themeFromSlug(item.slug) === theme);
  return (
    <article data-tilt="8" className={styles.factionCard} data-faction={theme} data-mine={mine} aria-labelledby={`faction-${theme}`}>
      <div className={styles.factionCover} aria-hidden="true">
        {faction?.cover ? <img src={faction.cover.src} alt="" width={faction.cover.width} height={faction.cover.height} loading="lazy" /> : null}
      </div>
      <div className={styles.factionBody}>
        <div className={f.spread}>
          <span className={styles.factionEmblem} aria-hidden="true">
            {FACTION_NAME[theme].replace('The ', '').charAt(0)}
          </span>
          {mine ? (
            <span className={`${f.chip} ${f.chipGold}`}>
              <CheckIcon size={12} strokeWidth={2.5} /> Your allegiance
            </span>
          ) : (
            <span className={f.chip}>
              <LockIcon size={12} /> Pardon required
            </span>
          )}
        </div>
        <h3 id={`faction-${theme}`} className={styles.factionName}>
          {FACTION_NAME[theme]}
        </h3>
        {faction ? <p className={styles.factionMeta}>{faction.metaphor}</p> : null}
        <p className={f.muted}>{faction?.tagline ?? faction?.description ?? ''}</p>
        <p className={f.fine}>{mine ? 'Avatars you can equip' : 'Avatars (locked to this faction)'}</p>
        <ul className={styles.rosterRow}>
          {roster.map((character) => (
            <li key={character.slug} data-equipped={character.slug === equipped} title={`${character.name} · ${character.title}`}>
              <img src={character.portrait.srcSmall} alt={character.name} width={character.portrait.width} height={character.portrait.height} loading="lazy" />
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function Allegiance() {
  const { me, characters, progression } = useFrontier();
  const [pardonOpen, setPardonOpen] = useState(false);
  // The server keeps the 90-day lock; this is only what it reports.
  const availableAt = progression?.pardon.availableAt ? new Date(progression.pardon.availableAt).getTime() : null;
  const lastSwitched = progression?.pardon.lastSwitchedAt ? new Date(progression.pardon.lastSwitchedAt) : null;
  // Rendered only on the client (the Frontier layout waits for the session), so reading the clock is safe.
  const [openedAt] = useState(() => Date.now());
  const locked = availableAt !== null && availableAt > openedAt;

  if (!characters) {
    return <EmptyState title="Unrolling the faction charter…" message="Loading factions and avatars from the Territories." />;
  }

  return (
    <div className={f.stack}>
      <p className={styles.lede}>
        You swore allegiance at signup, and that choice decides which avatars you can equip. Factions cannot be swapped from this page; the only
        way out is a Syndicate Pardon.
      </p>
      <div className={f.grid3} data-deal>
        {FACTION_ORDER.map((theme) => (
          <FactionRoster
            key={theme}
            theme={theme}
            mine={theme === me.faction}
            equipped={me.characterSlug}
            roster={characters.characters.filter((c) => c.faction && themeFromSlug(c.faction.slug) === theme)}
          />
        ))}
      </div>

      <section data-lit className={`${f.panel} ${styles.pardonPanel}`} aria-labelledby="pardon-title">
        <div className={f.stackSm}>
          <p className={f.eyebrow}>Faction switching</p>
          <h3 id="pardon-title" className={f.panelTitle}>
            Syndicate Pardon
          </h3>
          <p className={f.muted}>
            Detach from {FACTION_NAME[me.faction]}, pick a new faction and a new avatar, then confirm. Rank, credits and items ride with you.
          </p>
          <ul className={f.ruleList}>
            {PARDON_TERMS.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </div>
        <div className={styles.pardonAction}>
          {locked && availableAt ? (
            <>
              <span className={`${f.chip}`}>
                <LockIcon size={12} /> Locked
              </span>
              <p className={f.muted}>
                {lastSwitched
                  ? `You last switched factions on ${lastSwitched.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. `
                  : ''}
                Next pardon available{' '}
                {new Date(availableAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.
              </p>
            </>
          ) : (
            <Button onClick={() => setPardonOpen(true)}>Begin a Syndicate Pardon</Button>
          )}
        </div>
      </section>

      {pardonOpen ? <PardonDialog onClose={() => setPardonOpen(false)} /> : null}
    </div>
  );
}
