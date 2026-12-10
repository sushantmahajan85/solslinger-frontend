'use client';

/* eslint-disable @next/next/no-img-element -- portraits are served pre-optimised by the API */

import { useEffect, useRef, useState } from 'react';
import { Avatar, ConfirmDialog, FactionBadge } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { DUEL_TIMING } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { randomBetween } from '@/lib/frontier/hooks';
import type { MockPlayer } from '@/lib/frontier/mock';
import { formatCredits } from '@/lib/format';
import styles from './Duels.module.css';

type Phase = 'waiting' | 'ready' | 'countdown' | 'hold' | 'draw' | 'round' | 'done';

export interface RoundResult {
  winner: 'me' | 'them';
  myMs: number | null;
  theirMs: number;
  falseStart?: boolean;
  timeout?: boolean;
}

export interface SeriesResult {
  won: boolean;
  score: [number, number];
  rounds: RoundResult[];
  forfeit?: 'timeout' | 'left';
}

const score = (list: RoundResult[]): [number, number] => [
  list.filter((r) => r.winner === 'me').length,
  list.filter((r) => r.winner === 'them').length,
];

interface EngineEvents {
  phase: (phase: Phase) => void;
  count: (count: number) => void;
  rounds: (rounds: RoundResult[]) => void;
  finish: (result: SeriesResult) => void;
}

/** The duel's timeline, kept outside React: one instance per mounted duel. */
function createDuelEngine(on: EngineEvents) {
  let timers: number[] = [];
  let phase: Phase = 'waiting';
  let rounds: RoundResult[] = [];
  let drawAt = 0;
  let theirMs = 0;
  let finished = false;

  const later = (fn: () => void, ms: number) => {
    timers.push(window.setTimeout(fn, ms));
  };
  const clear = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };
  const go = (next: Phase) => {
    phase = next;
    on.phase(next);
  };

  const finish = (result: SeriesResult) => {
    if (finished) return;
    finished = true;
    clear();
    go('done');
    later(() => on.finish(result), 900);
  };

  const endRound = (round: RoundResult) => {
    clear();
    go('round');
    rounds = [...rounds, round];
    on.rounds(rounds);
    const [mine, theirs] = score(rounds);
    if (round.timeout) finish({ won: false, score: [mine, theirs], rounds, forfeit: 'timeout' });
    else if (mine >= DUEL_TIMING.winsNeeded || theirs >= DUEL_TIMING.winsNeeded)
      later(() => finish({ won: mine > theirs, score: [mine, theirs], rounds }), DUEL_TIMING.roundResultMs);
    else later(startRound, DUEL_TIMING.roundResultMs);
  };

  function startRound() {
    go('ready');
    later(() => {
      on.count(DUEL_TIMING.countdownSteps);
      go('countdown');
      for (let step = 1; step <= DUEL_TIMING.countdownSteps; step++) {
        later(() => {
          if (step < DUEL_TIMING.countdownSteps) on.count(DUEL_TIMING.countdownSteps - step);
          else go('hold');
        }, step * DUEL_TIMING.countdownStepMs);
      }
      const holdStart = DUEL_TIMING.countdownSteps * DUEL_TIMING.countdownStepMs;
      later(() => {
        if (phase !== 'hold') return;
        drawAt = performance.now();
        theirMs = randomBetween(DUEL_TIMING.opponentReactionMs);
        go('draw');
        // The opponent fires; if we have not, the round is theirs.
        later(() => {
          if (phase === 'draw') endRound({ winner: 'them', myMs: null, theirMs });
        }, theirMs);
        // Stalling past the round timeout forfeits the series.
        later(() => {
          if (phase === 'draw') endRound({ winner: 'them', myMs: null, theirMs, timeout: true });
        }, DUEL_TIMING.roundTimeoutMs);
      }, holdStart + randomBetween(DUEL_TIMING.drawDelayMs));
    }, DUEL_TIMING.readyMs);
  }

  return {
    start: () => later(startRound, 1_600),
    stop: clear,
    isFinished: () => finished,
    pull: () => {
      if (phase === 'countdown' || phase === 'hold' || phase === 'ready') {
        endRound({ winner: 'them', myMs: null, theirMs: 0, falseStart: true });
      } else if (phase === 'draw') {
        endRound({ winner: 'me', myMs: performance.now() - drawAt, theirMs });
      }
    },
    forfeit: () => {
      const [mine, theirs] = score(rounds);
      finish({ won: false, score: [mine, Math.max(theirs, DUEL_TIMING.winsNeeded)], rounds, forfeit: 'left' });
    },
  };
}

function Duelist({ src, fallback }: { src: string | undefined; fallback: React.ReactNode }) {
  return <span className={styles.duelPortrait}>{src ? <img src={src} alt="" /> : fallback}</span>;
}

/**
 * Best 2-of-3 quick-draw, simulated in the browser for this prototype.
 * Production: the server picks the draw moment, timestamps both clicks and decides every round.
 */
export function QuickDraw({
  opponent,
  stake,
  tierName,
  highRoller = false,
  onFinish,
}: {
  opponent: MockPlayer;
  stake: number;
  tierName: string;
  highRoller?: boolean;
  onFinish: (result: SeriesResult) => void;
}) {
  const { me, characterBySlug } = useFrontier();
  const ref = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [count, setCount] = useState(DUEL_TIMING.countdownSteps);
  const [rounds, setRounds] = useState<RoundResult[]>([]);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const engine = useRef<ReturnType<typeof createDuelEngine> | null>(null);
  const finishRef = useRef(onFinish);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  // Open full-screen and wait for the opponent to sit down.
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
    const duel = createDuelEngine({
      phase: setPhase,
      count: setCount,
      rounds: setRounds,
      finish: (result) => finishRef.current(result),
    });
    engine.current = duel;
    duel.start();
    return duel.stop;
  }, []);

  // Space or Enter draws too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      if ((event.target as HTMLElement)?.closest('[data-leave], [role="dialog"] footer')) return;
      event.preventDefault();
      engine.current?.pull();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pull = () => engine.current?.pull();

  const [mine, theirs] = score(rounds);
  const last = rounds[rounds.length - 1];
  const roundNumber = Math.min(rounds.length + (phase === 'round' || phase === 'done' ? 0 : 1), 3);

  const headline =
    phase === 'waiting'
      ? `Waiting for ${opponent.username}…`
      : phase === 'ready'
        ? 'Hands off the holster'
        : phase === 'countdown'
          ? String(count)
          : phase === 'hold'
            ? 'Steady…'
            : phase === 'draw'
              ? 'DRAW!'
              : phase === 'round' && last
                ? last.falseStart
                  ? 'False start!'
                  : last.timeout
                    ? 'Timed out'
                    : last.winner === 'me'
                      ? 'You were faster'
                      : `${opponent.username} was faster`
                : mine > theirs
                  ? 'Series won'
                  : 'Series lost';

  return (
    <dialog
      ref={ref}
      className={styles.duelScreen}
      data-phase={phase}
      data-hit={phase === 'round' && last ? last.winner : undefined}
      data-high={highRoller}
      aria-label={`Quick-draw duel against ${opponent.username}`}
      onCancel={(event) => {
        event.preventDefault();
        if (!engine.current?.isFinished()) setConfirmLeave(true);
      }}
    >
      <div className={styles.duelStage}>
        <div className={styles.duelSky} aria-hidden="true" />
        <div className={styles.duelSun} aria-hidden="true" />
        <div className={styles.duelTown} aria-hidden="true" />
        <div className={styles.duelDust} aria-hidden="true" />
        {phase === 'round' && last && !last.falseStart ? <div className={styles.muzzle} data-side={last.winner} aria-hidden="true" key={rounds.length} /> : null}
        <header className={styles.duelTop}>
          <span className={styles.duelTier}>
            {tierName} · {formatCredits(stake)} BC each
          </span>
          <span className={styles.duelRound}>Round {roundNumber} of 3 · best of 3</span>
          <Button variant="ghost" data-leave onClick={() => setConfirmLeave(true)} disabled={phase === 'done'}>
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
            <p className={styles.duelHeadline} key={`${phase}-${count}-${rounds.length}`}>
              {headline}
            </p>
            {phase === 'round' && last && !last.falseStart ? (
              <p className={styles.duelTimes}>
                You {last.myMs === null ? '—' : `${Math.round(last.myMs)} ms`} · {opponent.username} {Math.round(last.theirMs)} ms
              </p>
            ) : null}
            {phase === 'round' && last?.falseStart ? <p className={styles.duelTimes}>You drew before the call. Round to {opponent.username}.</p> : null}
            <p className={styles.duelScore}>
              {mine} – {theirs}
            </p>
          </div>

          <div className={styles.duelist} data-faction={opponent.faction} data-side="them">
            <Duelist src={characterBySlug(opponent.characterSlug)?.portrait.src} fallback={<Avatar slug={opponent.characterSlug} faction={opponent.faction} name={opponent.username} size={112} large />} />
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
            pull();
          }}
          onClick={(event) => {
            // Keyboard activation of the button; pointer presses are handled on pointerdown for fairness.
            if (event.detail === 0) pull();
          }}
          disabled={phase === 'waiting' || phase === 'round' || phase === 'done'}
        >
          {phase === 'draw' ? 'FIRE' : 'Draw'}
        </button>
        <p className={styles.duelHint}>Click, tap or press Space the instant you see DRAW!. Too early is a false start and loses the round.</p>
        <p className={styles.duelDisclaimer}>
          Prototype: timing runs in your browser. In production the server sets the draw moment and decides every round; nothing here is authoritative.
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
          engine.current?.forfeit();
        }}
      >
        <p>A disconnect or stall counts as an automatic forfeit. You lose your {formatCredits(stake)} BC stake.</p>
      </ConfirmDialog>
    </dialog>
  );
}
