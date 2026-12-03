'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useState } from 'react';
import { Avatar, ConfirmDialog, FactionBadge } from '@/components/frontier/ui';
import { toPlayer } from '@/components/lounge/useLounge';
import { Button } from '@/components/ui/Button';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatCredits } from '@/lib/format';
import { TIER_LABEL, useDuelHub } from './DuelHub';
import styles from './Duels.module.css';

function Duelist({ src, fallback }: { src: string | undefined; fallback: React.ReactNode }) {
  return <span className={styles.duelPortrait}>{src ? <img src={src} alt="" /> : fallback}</span>;
}

/**
 * Best 2-of-3 quick-draw. The server picks the moment DRAW! flashes, timestamps each shot when it
 * arrives and decides every round; this screen shows what it says and sends the shot.
 */
export function QuickDraw() {
  const { me, characterBySlug } = useFrontier();
  const { live, round, drawn, myId, rivalOf, shoot, forfeit } = useDuelHub();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [ref, setRef] = useState<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (ref && !ref.open) ref.showModal();
  }, [ref]);

  // Space or Enter fires too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      if ((event.target as HTMLElement)?.closest('[data-leave], [role="dialog"] footer')) return;
      event.preventDefault();
      shoot();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shoot]);

  if (!live || !myId) return null;
  const opponent = toPlayer(rivalOf(live));
  const myStake = live.challenger.id === myId ? live.challengerStake : live.opponentStake;
  const current = round && round.seriesId === live.id ? round : null;
  const phase = !current ? 'waiting' : current.phase === 'result' ? 'round' : drawn ? 'draw' : 'hold';
  const score = current?.score ?? live.score;
  const mine = score[myId] ?? 0;
  const theirs = score[opponent.id] ?? 0;
  const result = current?.phase === 'result' ? current : null;
  const iWon = result?.winnerId === myId;

  const headline =
    phase === 'waiting'
      ? 'Walk out to the street…'
      : phase === 'hold'
        ? 'Steady… hands off the holster'
        : phase === 'draw'
          ? 'DRAW!'
          : result?.falseStartBy
            ? result.falseStartBy === myId
              ? 'False start!'
              : `${opponent.username} jumped the call`
            : iWon
              ? 'You were faster'
              : `${opponent.username} was faster`;

  return (
    <dialog
      ref={setRef}
      className={styles.duelScreen}
      data-phase={phase}
      data-hit={result ? (iWon ? 'me' : 'them') : undefined}
      data-high={live.tier === 'HIGH'}
      aria-label={`Quick-draw duel against ${opponent.username}`}
      onCancel={(event) => {
        event.preventDefault();
        setConfirmLeave(true);
      }}
    >
      <div className={styles.duelStage}>
        <div className={styles.duelSky} aria-hidden="true" />
        <div className={styles.duelSun} aria-hidden="true" />
        <div className={styles.duelTown} aria-hidden="true" />
        <div className={styles.duelDust} aria-hidden="true" />
        {result && !result.falseStartBy ? <div className={styles.muzzle} data-side={iWon ? 'me' : 'them'} aria-hidden="true" key={result.n} /> : null}
        <header className={styles.duelTop}>
          <span className={styles.duelTier}>
            {TIER_LABEL[live.tier]} · your stake {formatCredits(myStake)} AC
          </span>
          <span className={styles.duelRound}>Round {Math.min(current?.n ?? 1, 3)} of 3 · best of 3</span>
          <Button variant="ghost" data-leave onClick={() => setConfirmLeave(true)}>
            Leave duel
          </Button>
        </header>

        <div className={styles.duelists}>
          <div className={styles.duelist} data-faction={me.faction} data-side="me">
            <Duelist src={me.character?.portrait.src} fallback={<Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={112} large />} />
            <strong>{me.username}</strong>
            <FactionBadge faction={me.faction} />
            <span className={styles.pips} aria-label={`${mine} rounds won`}>
              {[0, 1].map((i) => (
                <span key={i} data-on={i < mine} />
              ))}
            </span>
          </div>

          <div className={styles.duelCenter} aria-live="assertive">
            <p className={styles.duelHeadline} key={`${phase}-${current?.n ?? 0}`}>
              {headline}
            </p>
            {result && !result.falseStartBy && typeof result.ms === 'number' ? (
              <p className={styles.duelTimes}>
                {iWon ? 'You' : opponent.username} fired in {result.ms} ms after the call
              </p>
            ) : null}
            {result?.falseStartBy === myId ? <p className={styles.duelTimes}>You drew before the call. Round to {opponent.username}.</p> : null}
            <p className={styles.duelScore}>
              {mine} – {theirs}
            </p>
          </div>

          <div className={styles.duelist} data-faction={opponent.faction} data-side="them">
            <Duelist
              src={characterBySlug(opponent.characterSlug)?.portrait.src}
              fallback={<Avatar slug={opponent.characterSlug} faction={opponent.faction} name={opponent.username} size={112} large />}
            />
            <strong>{opponent.username}</strong>
            <FactionBadge faction={opponent.faction} />
            <span className={styles.pips} aria-label={`${theirs} rounds won`}>
              {[0, 1].map((i) => (
                <span key={i} data-on={i < theirs} />
              ))}
            </span>
          </div>
        </div>

        <button
          type="button"
          className={styles.drawButton}
          onPointerDown={(event) => {
            event.preventDefault();
            shoot();
          }}
          onClick={(event) => {
            // Keyboard activation of the button; pointer presses are handled on pointerdown for fairness.
            if (event.detail === 0) shoot();
          }}
          disabled={phase === 'waiting' || phase === 'round'}
        >
          {phase === 'draw' ? 'FIRE' : 'Draw'}
        </button>
        <p className={styles.duelHint}>
          Click, tap or press Space the instant you see DRAW!. Too early is a false start and loses the round. The server keeps the time.
        </p>
      </div>

      <ConfirmDialog
        open={confirmLeave}
        eyebrow="Leave the duel?"
        title="Walking away forfeits the series"
        confirmLabel="Forfeit and leave"
        danger
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          void forfeit();
        }}
      >
        <p>Leaving or disconnecting counts as an automatic forfeit. You lose your {formatCredits(myStake)} AC stake.</p>
      </ConfirmDialog>
    </dialog>
  );
}
