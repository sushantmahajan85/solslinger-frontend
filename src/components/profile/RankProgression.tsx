'use client';

import { ProgressBar, frontierStyles as f } from '@/components/frontier/ui';
import { RANK_LABEL, RANK_ORDER, RANK_PATHS, type RankPathId } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { pathProgress, type PathProgress } from '@/lib/frontier/hooks';
import { formatCredits } from '@/lib/format';
import type { Rank } from '@/lib/types';
import styles from './Profile.module.css';

const formatValue = (path: RankPathId, value: number) =>
  RANK_PATHS[path].unit === 'ac' ? `${formatCredits(Math.round(value))} AC` : `$${value.toFixed(value >= 100 ? 0 : 2)}`;

function PathCard({ progress, current, note }: { progress: PathProgress; current: Rank; note?: string }) {
  const config = RANK_PATHS[progress.path];
  const leading = progress.rank === current;
  const thresholds = config.thresholds;
  const currentIndex = RANK_ORDER.indexOf(progress.rank);

  return (
    <article data-lit className={`${f.panel} ${styles.pathCard}`} aria-labelledby={`path-${progress.path}`}>
      <div className={f.panelHead}>
        <div className={f.stackSm}>
          <p className={f.eyebrow}>{config.short}</p>
          <h3 id={`path-${progress.path}`} className={f.panelTitle}>
            {config.label}
          </h3>
        </div>
        {progress.next === null ? (
          <span className={`${f.chip} ${f.chipGold}`}>Legend reached</span>
        ) : leading ? (
          <span className={`${f.chip} ${f.chipGold}`}>Sets your rank</span>
        ) : (
          <span className={f.chip}>Behind your other path</span>
        )}
      </div>

      <p className={styles.pathValue}>
        <span className={f.number}>{formatValue(progress.path, progress.value)}</span>
        <span className={styles.pathValueLabel}>current</span>
      </p>

      <ol className={styles.ladder} aria-label={`${config.label} ladder`}>
        {RANK_ORDER.map((rank, index) => {
          const state = index < currentIndex ? 'passed' : index === currentIndex ? 'current' : 'locked';
          return (
            <li key={rank} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
              <span className={styles.ladderNode} aria-hidden="true" />
              <span className={styles.ladderRank}>{RANK_LABEL[rank]}</span>
              <span className={styles.ladderValue}>
                {thresholds[rank] === 0 ? 'Start' : `${formatValue(progress.path, thresholds[rank])}${rank === 'LEGEND' ? '+' : ''}`}
              </span>
            </li>
          );
        })}
      </ol>

      {progress.next ? (
        <div className={f.stackSm}>
          <div className={f.spread}>
            <span className={f.muted}>
              {RANK_LABEL[progress.rank]} → <strong className={f.gold}>{RANK_LABEL[progress.next]}</strong>
            </span>
            <span className={`${f.fine} ${f.number}`}>{Math.round(progress.ratio * 100)}%</span>
          </div>
          <ProgressBar value={progress.ratio} label={`Progress to ${RANK_LABEL[progress.next]} on the ${config.short}`} />
          <dl className={styles.pathFacts}>
            <div>
              <dt>Next threshold</dt>
              <dd>{formatValue(progress.path, progress.nextThreshold ?? 0)}</dd>
            </div>
            <div>
              <dt>Remaining</dt>
              <dd>{formatValue(progress.path, progress.remaining)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className={f.muted}>The top of this ladder. Nothing left to prove here.</p>
      )}
      {note ? <p className={f.prototype}>{note}</p> : null}
    </article>
  );
}

export function RankProgression() {
  const { me, lifetimeAc, slingerUsd, paymentCatalog } = useFrontier();
  const credits = pathProgress('credits', lifetimeAc);
  const wallet = pathProgress('wallet', slingerUsd ?? 0);
  const best = RANK_ORDER.indexOf(credits.rank) >= RANK_ORDER.indexOf(wallet.rank) ? credits : wallet;
  const closest = [credits, wallet].filter((p) => p.next).sort((a, b) => b.ratio - a.ratio)[0];

  return (
    <div className={styles.rankTab}>
      <div data-lit className={`${f.panel} ${f.panelGold} ${styles.rankSummary}`}>
        <div className={styles.rankSeal} aria-hidden="true">
          <span>{RANK_LABEL[me.rank].charAt(0)}</span>
        </div>
        <div className={f.stackSm}>
          <p className={f.eyebrow}>Current rank</p>
          <h3 className={styles.rankTitle}>{RANK_LABEL[me.rank]}</h3>
          <p className={f.muted}>
            Two roads lead up the ladder and you hold the higher of the two. Your rank currently comes from the{' '}
            <strong>{RANK_PATHS[best.path].short}</strong>.
            {closest?.next
              ? ` Closest rank-up: ${RANK_LABEL[closest.next]} via the ${RANK_PATHS[closest.path].short}, ${formatValue(
                  closest.path,
                  closest.remaining,
                )} to go.`
              : ' Both ladders are complete.'}
          </p>
        </div>
      </div>

      <div className={f.grid2}>
        <PathCard progress={credits} current={me.rank} />
        <PathCard
          progress={wallet}
          current={me.rank}
          note={
            slingerUsd === null
              ? paymentCatalog?.mode === 'devnet' || paymentCatalog?.mode === 'mainnet'
                ? 'Your $SLINGER balance could not be read from Solana; counted as $0 for now.'
                : 'Sandbox mode holds no $SLINGER, so this path reads $0.'
              : `Valued at $${paymentCatalog?.priceUsd.toFixed(2)} per $SLINGER (mock price while no pool exists).`
          }
        />
      </div>
    </div>
  );
}
