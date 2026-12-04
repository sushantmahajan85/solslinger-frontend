'use client';

import { useCallback, useEffect, useState } from 'react';
import { PayDialog } from '@/components/bank/PayDialog';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { BadgeIcon, StarIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { POSSE_PASS_BENEFITS } from '@/lib/frontier/config';
import { formatUsd } from '@/lib/format';
import { useSession } from '@/lib/session';
import type { PaymentCatalog } from '@/lib/types';
import styles from './PosseNotice.module.css';

const STEPS = [
  {
    eyebrow: 'The posse',
    title: 'A soulbound pass',
    body: 'Ten dollars, once. It stays on this wallet. Rank, credits and the face you swore to stay yours.',
  },
  {
    eyebrow: 'What you ride with',
    title: 'Five doors open',
    body: null,
  },
  {
    eyebrow: 'The Bank',
    title: 'Pay with $SLINGER',
    body: 'The Bank quotes the pass. You sign in your wallet. No seed phrase. No private key.',
  },
] as const;

export function PosseNotice() {
  const { token } = useSession();
  const toast = useToast();
  const [hot, setHot] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [paying, setPaying] = useState(false);
  const [catalog, setCatalog] = useState<PaymentCatalog | null>(null);
  const [owned, setOwned] = useState(false);

  const posse = catalog?.actions.find((action) => action.id === 'POSSE_PASS');
  const last = STEPS.length - 1;
  const current = STEPS[step];
  const price = posse ? formatUsd(posse.usdCents) : '$10';

  const load = useCallback(async () => {
    if (!token) return;
    const [{ payments }, nextCatalog] = await Promise.all([api.payments(token), api.paymentCatalog(token)]);
    setCatalog(nextCatalog);
    setOwned(payments.some((payment) => payment.action === 'POSSE_PASS' && payment.status === 'SETTLED'));
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    void load().catch(() => {
      if (!cancelled) setCatalog(null);
    });
    return () => {
      cancelled = true;
    };
  }, [token, load]);

  const open = () => {
    if (owned) {
      toast.show({
        tone: 'success',
        eyebrow: 'Posse Pass',
        title: 'You already ride with the posse',
        message: 'The Verified seal is on this wallet.',
      });
      return;
    }
    setStep(0);
    setTourOpen(true);
  };

  const startPay = () => {
    if (!posse || !catalog?.mode) {
      toast.show({
        tone: 'error',
        title: 'The Bank is quiet',
        message: 'Paid actions are not open yet. Try the Bank counter in a moment.',
      });
      return;
    }
    setTourOpen(false);
    setPaying(true);
  };

  return (
    <>
      <button
        type="button"
        className={styles.notice}
        data-active={hot || undefined}
        data-owned={owned || undefined}
        aria-label={owned ? 'Posse Pass, already owned' : 'Posse Pass. Tap to join.'}
        onPointerEnter={() => setHot(true)}
        onPointerLeave={() => setHot(false)}
        onFocus={() => setHot(true)}
        onBlur={() => setHot(false)}
        onClick={open}
      >
        <span className={styles.shadow} aria-hidden="true" />
        <span className={styles.coaster} aria-hidden="true" />
        <span className={styles.drink} aria-hidden="true">
          <span className={styles.glass} />
          <span className={styles.glassShine} />
        </span>
        {owned ? null : (
          <span className={styles.tip} aria-hidden="true">
            Click me
          </span>
        )}
        <span className={styles.pass}>
          <span className={styles.foil} aria-hidden="true" />
          <span className={styles.seal} aria-hidden="true">
            <BadgeIcon size={22} />
          </span>
          <span className={styles.legend}>
            <span className={styles.title}>Posse Pass</span>
            <span className={styles.meta}>{owned ? 'Verified' : `${price} · Tap to join`}</span>
          </span>
        </span>
      </button>

      <Dialog
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        themed
        eyebrow={current.eyebrow}
        title={current.title}
        footer={
          <>
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep((currentStep) => currentStep - 1)}>
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => setTourOpen(false)}>
                Not now
              </Button>
            )}
            {step < last ? (
              <Button onClick={() => setStep((currentStep) => currentStep + 1)}>Next</Button>
            ) : (
              <Button onClick={startPay}>Buy the Posse Pass · {price}</Button>
            )}
          </>
        }
      >
        <div className={styles.tour}>
          <ol className={styles.dots} aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((item, index) => (
              <li key={item.title} data-on={index === step || undefined}>
                <span className="visually-hidden">
                  {index + 1}. {item.title}
                  {index === step ? ', current' : ''}
                </span>
              </li>
            ))}
          </ol>

          {current.body ? <p className={styles.copy}>{current.body}</p> : null}

          {step === 1 ? (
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
          ) : null}

          {step === last ? (
            <p className={styles.fine}>One-time. The Bank records the split. Duplicate clicks cannot double-charge.</p>
          ) : null}
        </div>
      </Dialog>

      {paying && posse && catalog && token ? (
        <PayDialog
          action={posse}
          catalog={catalog}
          token={token}
          onClose={() => setPaying(false)}
          refresh={async () => {
            await load().catch(() => undefined);
          }}
          onSettled={() => {
            setOwned(true);
            toast.show({
              tone: 'success',
              eyebrow: 'Posse Pass',
              title: 'Welcome to the posse',
              message: 'The Verified seal is live on this wallet.',
            });
          }}
          context={
            <p className={styles.payNote}>
              One-time membership. Unlocks the Verified badge, the 12-image canvas, +5% daily points, higher drops and 15
              teaser peeks a day.
            </p>
          }
        />
      ) : null}
    </>
  );
}
