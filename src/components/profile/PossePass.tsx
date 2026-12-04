'use client';

import { frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { CheckIcon, StarIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { LOUNGE, POSSE_PASS_BENEFITS } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatDateTime, formatUsd } from '@/lib/format';
import styles from './Profile.module.css';

export function PossePass() {
  const { posseOwned, priceOf, pay, payments, me, profile } = useFrontier();
  const toast = useToast();
  const price = priceOf('POSSE_PASS');
  const receipt = payments.find((p) => p.action === 'POSSE_PASS' && p.status === 'SETTLED');
  const grantedAt = profile.pass?.grantedAt ?? receipt?.settledAt ?? null;

  const buy = () =>
    pay('POSSE_PASS', {
      context: (
        <p className={f.note}>
          One-time purchase. Unlocks the Verified badge, your 12-image Profile Canvas, +5% daily points, higher drops and{' '}
          {LOUNGE.peeksPerDay.posse} teaser peeks per day.
        </p>
      ),
      onSettled: () =>
        toast.show({ tone: 'success', eyebrow: 'Posse Pass', title: 'Welcome to the posse', message: 'Your Verified badge is live.' }),
    });

  return (
    <div className={styles.posseLayout}>
      <article data-tilt="10" className={styles.pass} data-owned={posseOwned} aria-labelledby="pass-title">
        <span data-glare aria-hidden="true" />
        <div className={styles.foil} aria-hidden="true" />
        <div className={styles.passEdge} aria-hidden="true" />
        <p className={styles.passOverline}>The Bleeding Banks Territories · Admit one</p>
        <h3 id="pass-title" className={styles.passTitle} data-pop="high">
          Posse Pass
        </h3>
        <p className={styles.passHolder}>
          Issued to <strong>{me.username}</strong>
        </p>
        <div className={styles.passPrice}>
          <strong>{formatUsd(price.usdCents)}</strong>
          <span>one-time{price.amount ? ` · ${price.amount}` : ''}</span>
        </div>
        <div className={styles.passStamp} aria-hidden="true">
          {posseOwned ? 'Verified' : 'Unclaimed'}
        </div>
        {posseOwned ? (
          <p className={styles.passOwned}>
            <CheckIcon size={16} strokeWidth={2.5} /> Owned
            {grantedAt ? ` since ${formatDateTime(grantedAt)}` : ''}
          </p>
        ) : (
          <Button size="lg" fullWidth onClick={buy}>
            Buy the Posse Pass · {formatUsd(price.usdCents)}
          </Button>
        )}
        <p className={styles.passFine}>Paid through the Bank with $SLINGER. Never asks for a seed phrase or private key.</p>
      </article>

      <section data-lit className={f.panel} aria-labelledby="benefits-title">
        <h3 id="benefits-title" className={f.panelTitle}>
          What the pass carries
        </h3>
        <ul className={styles.benefits}>
          {POSSE_PASS_BENEFITS.map((benefit) => (
            <li key={benefit.title} data-owned={posseOwned}>
              <span className={styles.benefitIcon} aria-hidden="true">
                {posseOwned ? <CheckIcon size={14} strokeWidth={2.5} /> : <StarIcon size={14} />}
              </span>
              <div>
                <p className={styles.benefitTitle}>{benefit.title}</p>
                <p className={f.muted}>{benefit.detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <dl className={styles.compare}>
          <div>
            <dt>Teaser peeks / day</dt>
            <dd>
              <span>{LOUNGE.peeksPerDay.free}</span> → <strong>{LOUNGE.peeksPerDay.posse}</strong>
            </dd>
          </div>
          <div>
            <dt>Daily point boost</dt>
            <dd>
              <span>0%</span> → <strong>+5%</strong>
            </dd>
          </div>
          <div>
            <dt>Profile Canvas</dt>
            <dd>
              <span>None</span> → <strong>12 images</strong>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
