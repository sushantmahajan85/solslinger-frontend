'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useState } from 'react';
import { Pick } from '@/components/payment/Pick';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Field';
import { CheckIcon, MegaphoneIcon, SearchIcon, StarIcon } from '@/components/ui/Icons';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import {
  FACTION_NAME,
  FACTION_ORDER,
  FACTION_SLUG,
  LOUNGE,
  PARDON,
  PARDON_TERMS,
  POSSE_PASS_BENEFITS,
} from '@/lib/frontier/config';
import { useSandbox } from '@/lib/sandbox';
import { useSession } from '@/lib/session';
import type { Character, FactionTheme, LoungePlayer } from '@/lib/types';
import { type FlowProps, Walkthrough } from './Walkthrough';
import styles from './Shop.module.css';

const FACTION_METAPHOR: Record<FactionTheme, string> = {
  outlaws: 'Day Traders',
  vance: 'The Ledger',
  gamblers: 'The Liquidity Syndicate',
};

const minutes = (ms: number) => Math.round(ms / 60_000);
const nameOf = (player: LoungePlayer) => player.username ?? player.character?.name ?? 'An outlaw';

/** Initials on the player's faction colour, for lists where no portrait is loaded. */
function Initials({ name, faction }: { name: string; faction?: FactionTheme | null }) {
  const letters = name
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className={styles.initials} data-faction={faction ?? undefined} aria-hidden="true">
      {letters || '?'}
    </span>
  );
}

/** A step body that is only a paragraph of copy. */
const Copy = ({ children }: { children: React.ReactNode }) => <p className={styles.copy}>{children}</p>;

function PayNote() {
  return (
    <p className={styles.fine}>
      Paid through the Bank with $SLNGR. You approve one transfer in your wallet; nobody ever asks for a seed phrase
      or private key. Duplicate clicks cannot double-charge.
    </p>
  );
}

/* ---------------------------------------------------------------- Posse Pass */

export function PossePassFlow({ label, price, payBlocked, onClose, onPay }: FlowProps) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  return (
    <Walkthrough
      id="POSSE_PASS"
      label={label}
      price={price}
      step={step}
      onStep={setStep}
      onClose={onClose}
      payBlocked={payBlocked}
      onFinish={() =>
        onPay({
          onSettled: () =>
            toast.show({
              tone: 'success',
              eyebrow: 'Posse Pass',
              title: 'Welcome to the posse',
              message: 'The Verified seal is live on this wallet.',
            }),
        })
      }
      steps={[
        {
          eyebrow: 'The posse',
          title: 'A soulbound pass',
          body: (
            <Copy>
              Ten dollars, once. It stays on this wallet for good. Rank, credits and the face you swore to stay yours.
            </Copy>
          ),
        },
        {
          eyebrow: 'What you ride with',
          title: 'Five doors open',
          body: (
            <ul className={styles.benefits}>
              {POSSE_PASS_BENEFITS.map((benefit) => (
                <li key={benefit.title}>
                  <StarIcon size={14} />
                  <span>
                    <strong>{benefit.title}</strong>
                    {benefit.detail}
                  </span>
                </li>
              ))}
            </ul>
          ),
        },
        {
          eyebrow: 'The Bank',
          title: 'Pay with $SLNGR',
          body: (
            <>
              <Copy>The Bank quotes the pass. You sign once in your wallet and the seal is yours.</Copy>
              <PayNote />
            </>
          ),
        },
      ]}
    />
  );
}

/* ---------------------------------------------------------------- Syndicate Pardon */

export function PardonFlow({ label, price, payBlocked, onClose, onPay }: FlowProps) {
  const { profile, token } = useSession();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [target, setTarget] = useState<FactionTheme | null>(null);
  // undefined: not loaded yet; null: could not load.
  const [roster, setRoster] = useState<Character[] | null | undefined>(undefined);
  const [characterSlug, setCharacterSlug] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const current = profile?.faction?.themeKey ?? null;
  const options = FACTION_ORDER.filter((theme) => theme !== current);
  const chosen = roster?.find((c) => c.slug === characterSlug) ?? null;

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    api
      .factionCharacters(FACTION_SLUG[target])
      .then(({ characters }) => !cancelled && setRoster(characters))
      .catch(() => !cancelled && setRoster(null));
    return () => {
      cancelled = true;
    };
  }, [target, attempt]);

  const pickFaction = (theme: FactionTheme) => {
    if (theme === target) return;
    setTarget(theme);
    setRoster(undefined);
    setCharacterSlug(null);
  };

  return (
    <Walkthrough
      id="SYNDICATE_PARDON"
      label={label}
      price={price}
      step={step}
      onStep={setStep}
      onClose={onClose}
      payBlocked={token ? payBlocked : 'Sign in again to buy a pardon.'}
      onFinish={() => {
        if (!target || !chosen) return;
        onPay({
          params: { faction: FACTION_SLUG[target], character: chosen.slug },
          context: (
            <Pick
              label="Riding as"
              media={<img src={chosen.portrait.srcSmall} alt="" width={chosen.portrait.width} height={chosen.portrait.height} />}
              title={chosen.name}
              detail={`${current ? FACTION_NAME[current] : 'Your faction'} → ${FACTION_NAME[target]}`}
            />
          ),
          onSettled: () =>
            toast.show({
              tone: 'success',
              eyebrow: 'Syndicate Pardon',
              title: `You now ride with ${FACTION_NAME[target]}`,
              message: `Your next switch is possible in ${PARDON.lockDays} days.`,
            }),
        });
      }}
      steps={[
        {
          eyebrow: 'Syndicate Pardon',
          title: 'Switch your allegiance',
          ready: agreed,
          body: (
            <>
              <Copy>
                Leave {current ? FACTION_NAME[current] : 'your faction'} and swear to another. The Syndicate signs the
                papers; the territories remember.
              </Copy>
              <ul className={styles.terms}>
                {PARDON_TERMS.map((term) => (
                  <li key={term}>{term}</li>
                ))}
              </ul>
              <Checkbox label="I understand what the pardon changes." checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            </>
          ),
        },
        {
          eyebrow: 'New faction',
          title: 'Who do you ride with now?',
          ready: Boolean(target),
          body: (
            <div className={styles.choices} role="radiogroup" aria-label="New faction">
              {options.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  role="radio"
                  aria-checked={target === theme}
                  className={styles.choice}
                  data-faction={theme}
                  onClick={() => pickFaction(theme)}
                >
                  <span className={styles.swatch} aria-hidden="true" />
                  <span className={styles.choiceText}>
                    <strong>{FACTION_NAME[theme]}</strong>
                    <span>{FACTION_METAPHOR[theme]}</span>
                  </span>
                  {target === theme ? <CheckIcon size={16} /> : null}
                </button>
              ))}
            </div>
          ),
        },
        {
          eyebrow: 'New avatar',
          title: target ? `Ride for ${FACTION_NAME[target]} as…` : 'Choose who you ride as',
          ready: Boolean(chosen),
          body:
            roster === undefined ? (
              <div className={styles.loading}>
                <Spinner size={20} label="Loading characters" />
              </div>
            ) : roster === null ? (
              <div className={styles.loading}>
                <p className={styles.fine}>The roster could not be read.</p>
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  Try again
                </Button>
              </div>
            ) : (
              <div className={styles.portraits} role="radiogroup" aria-label="New character">
                {roster.map((character) => (
                  <button
                    key={character.slug}
                    type="button"
                    role="radio"
                    aria-checked={characterSlug === character.slug}
                    className={styles.portrait}
                    onClick={() => setCharacterSlug(character.slug)}
                  >
                    <img src={character.portrait.srcSmall} alt="" width={character.portrait.width} height={character.portrait.height} />
                    <span>
                      <strong>{character.name}</strong>
                      {character.title}
                    </span>
                  </button>
                ))}
              </div>
            ),
        },
        {
          eyebrow: 'Confirm',
          title: 'Sign the pardon',
          body: (
            <>
              <div className={styles.summary}>
                {chosen ? (
                  <img src={chosen.portrait.srcSmall} alt="" width={chosen.portrait.width} height={chosen.portrait.height} />
                ) : null}
                <p>
                  {current ? FACTION_NAME[current] : 'Your faction'} → <strong>{target ? FACTION_NAME[target] : ''}</strong>
                  <br />
                  Riding as <strong>{chosen?.name}</strong>
                </p>
              </div>
              <PayNote />
            </>
          ),
        },
      ]}
    />
  );
}

/* ---------------------------------------------------------------- Buy This Outlaw a Drink */

export function DrinkFlow({ label, price, payBlocked, onClose, onPay }: FlowProps) {
  const { token } = useSession();
  const toast = useToast();
  const [step, setStep] = useState(0);
  // undefined: searching; null: could not search.
  const [result, setResult] = useState<{ key: string; list: LoungePlayer[] | null } | null>(null);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [recipient, setRecipient] = useState<LoungePlayer | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Sandbox: with nobody to choose (nobody exists yet, or the search is down) the drink can still be simulated.
  const [sandbox] = useSandbox();
  const key = `${term}#${attempt}`;
  const players = result?.key === key ? result.list : undefined;
  const standIn = sandbox && !term && (players === null || (players !== undefined && players.length === 0));

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const id = setTimeout(() => setTerm(query.trim().toLowerCase()), 300);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .searchUsers(token, term)
      .then(({ players: list }) => !cancelled && setResult({ key, list }))
      .catch(() => !cancelled && setResult({ key, list: null }));
    return () => {
      cancelled = true;
    };
  }, [token, term, attempt, key]);

  return (
    <Walkthrough
      id="DRINK"
      label={label}
      price={price}
      step={step}
      onStep={setStep}
      onClose={onClose}
      payBlocked={payBlocked}
      onFinish={() => {
        if (!recipient && !standIn) return;
        const name = recipient ? nameOf(recipient) : 'a stand-in outlaw';
        onPay({
          ...(recipient && { params: { recipient: recipient.id } }),
          context: (
            <Pick
              label="Drink for"
              media={recipient ? <Initials name={name} faction={recipient.faction?.themeKey} /> : undefined}
              title={name}
              detail={recipient?.faction?.name ? `${recipient.faction.name} · private bar invite` : 'Private bar invite'}
            />
          ),
          onSettled: () =>
            toast.show({
              tone: 'success',
              eyebrow: 'Drink sent',
              title: `Invite on its way to ${name}`,
              message: `They have ${minutes(LOUNGE.drinkInviteTtlMs)} minutes to accept.`,
            }),
        });
      }}
      steps={[
        {
          eyebrow: 'Buy This Outlaw a Drink',
          title: 'A round for someone',
          body: (
            <>
              <Copy>
                Slide a whiskey down the bar. The drink invites another outlaw to a private room. If they accept, you
                can talk alone and see each other&apos;s hidden Profile Canvas.
              </Copy>
              <ul className={styles.terms}>
                <li>The invite waits {minutes(LOUNGE.drinkInviteTtlMs)} minutes for an answer.</li>
                <li>One open invite per outlaw at a time.</li>
                <li>Sending a drink earns you leaderboard points.</li>
              </ul>
            </>
          ),
        },
        {
          eyebrow: 'Who is it for',
          title: 'Choose an outlaw',
          // Where the item is not on sale (mainnet), an unreachable search must not stop the walk to the closing notice.
          ready: Boolean(recipient) || standIn || (Boolean(payBlocked) && players === null),
          body:
            standIn ? (
              <p className={styles.fine}>
                Sandbox: there is nobody to choose yet, so this drink is simulated for a stand-in outlaw.
              </p>
            ) : (
              <>
                <label className={styles.search}>
                  <SearchIcon size={15} />
                  <input
                    type="search"
                    placeholder="Search by username"
                    value={query}
                    onChange={(e) => setQuery(e.target.value.replace(/\s/g, ''))}
                    aria-label="Search outlaws by username"
                    maxLength={32}
                  />
                </label>
                {players === undefined ? (
                  <div className={styles.loading}>
                    <Spinner size={20} label="Searching" />
                  </div>
                ) : players === null ? (
                  <div className={styles.loading}>
                    <p className={styles.fine}>The search could not be reached.</p>
                    <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                      Try again
                    </Button>
                  </div>
                ) : (
                  <div className={styles.people} role="radiogroup" aria-label="Who the drink is for">
                    {players.map((player) => (
                      <button
                        key={player.id}
                        type="button"
                        role="radio"
                        aria-checked={recipient?.id === player.id}
                        className={styles.person}
                        onClick={() => setRecipient(player)}
                      >
                        <Initials name={nameOf(player)} faction={player.faction?.themeKey} />
                        <span className={styles.personText}>
                          <strong>
                            {nameOf(player)}
                            {player.verified ? <StarIcon size={12} aria-label="Verified" /> : null}
                          </strong>
                          <span>{player.faction?.name ?? 'No faction'}</span>
                        </span>
                        <span className={styles.presence} data-online={player.online || undefined}>
                          {player.online ? 'Online' : 'Away'}
                        </span>
                      </button>
                    ))}
                    {players.length === 0 ? (
                      <p className={styles.fine}>{term ? 'No outlaw by that name.' : 'Nobody else has signed up yet.'}</p>
                    ) : null}
                  </div>
                )}
              </>
            ),
        },
        {
          eyebrow: 'Confirm',
          title: 'Pour the drink',
          body: (
            <>
              <div className={styles.summary}>
                {recipient ? <Initials name={nameOf(recipient)} faction={recipient.faction?.themeKey as FactionTheme | undefined} /> : null}
                <p>
                  A private bar invite for <strong>{recipient ? nameOf(recipient) : 'the outlaw you pick'}</strong>
                  <br />
                  {recipient?.faction?.name}
                </p>
              </div>
              <PayNote />
            </>
          ),
        },
      ]}
    />
  );
}

/* ---------------------------------------------------------------- Megaphone Pin */

export function MegaphoneFlow({ label, price, payBlocked, onClose, onPay }: FlowProps) {
  const { profile } = useSession();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [text, setText] = useState('');
  const message = text.trim();
  const max = LOUNGE.megaphoneMaxLength;
  const name = profile?.username ?? profile?.character?.name ?? 'You';
  const duration = minutes(LOUNGE.megaphoneDurationMs);

  const preview = (
    <div className={styles.pin}>
      <MegaphoneIcon size={18} />
      <div>
        <strong>{name}</strong>
        <p>{message || 'Your message shows here.'}</p>
      </div>
      <span>{duration}m</span>
    </div>
  );

  return (
    <Walkthrough
      id="MEGAPHONE_PIN"
      label={label}
      price={price}
      step={step}
      onStep={setStep}
      onClose={onClose}
      payBlocked={payBlocked}
      onFinish={() => {
        if (!message) return;
        onPay({
          params: { message },
          context: (
            <Pick
              label="Your pin"
              media={<MegaphoneIcon size={22} />}
              title={`“${message}”`}
              detail={`Pinned in gold for ${duration} minutes`}
            />
          ),
          onSettled: () =>
            toast.show({
              tone: 'success',
              eyebrow: 'Megaphone Pin',
              title: 'Your message is pinned',
              message: `It stays at the top of the lounge for ${duration} minutes.`,
            }),
        });
      }}
      steps={[
        {
          eyebrow: 'Megaphone Pin',
          title: 'Get the whole saloon’s attention',
          body: (
            <>
              <Copy>
                Your message is pinned in gold at the top of the Live Lounge for {duration} minutes, where every outlaw in
                the room sees it.
              </Copy>
              <ul className={styles.terms}>
                <li>Up to {max} characters.</li>
                <li>If another pin is up, yours goes up the moment it ends.</li>
                <li>Pinning earns you leaderboard points.</li>
              </ul>
            </>
          ),
        },
        {
          eyebrow: 'Your message',
          title: 'Say it once, loud',
          ready: message.length > 0,
          body: (
            <>
              <label className={styles.compose}>
                <span className="visually-hidden">Message</span>
                <textarea
                  value={text}
                  maxLength={max}
                  rows={3}
                  placeholder="Drinks on the house at the Raven tonight…"
                  onChange={(e) => setText(e.target.value)}
                />
                <span className={styles.counter} data-full={text.length >= max || undefined}>
                  {text.length}/{max}
                </span>
              </label>
              {preview}
            </>
          ),
        },
        {
          eyebrow: 'Confirm',
          title: 'Pin it',
          body: (
            <>
              {preview}
              <PayNote />
            </>
          ),
        },
      ]}
    />
  );
}
