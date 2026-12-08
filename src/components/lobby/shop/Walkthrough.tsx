'use client';

/* eslint-disable @next/next/no-img-element -- item art is pre-sized WebP */

import { ITEM_IMAGES } from '@/components/payment/ItemArt';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, WalletIcon } from '@/components/ui/Icons';
import type { PaidActionId, Payment } from '@/lib/types';
import styles from './Shop.module.css';

/** What a finished walkthrough hands to the checkout. */
export interface Purchase {
  /** Sent with the quote: the API checks it (pardon target, drink recipient, pin message). */
  params?: Record<string, string>;
  /** Shown under the item in the checkout, e.g. who the drink is for. */
  context?: React.ReactNode;
  onSettled?: (payment: Payment) => void;
}

/** Shared by every item's walkthrough. */
export interface FlowProps {
  label: string;
  /** "$10 · 100 $SLINGER" */
  price: string;
  /** Why the last step cannot go on to payment yet (counter closed, not sold on mainnet), or null. */
  payBlocked: string | null;
  onClose: () => void;
  onPay: (purchase: Purchase) => void;
}

export interface WalkStep {
  eyebrow: string;
  title: string;
  body: React.ReactNode;
  /** False keeps Next disabled until the player has chosen or written what the step asks for. */
  ready?: boolean;
}

/**
 * A short guided tour before a purchase: Next, Next, then the checkout. Each item supplies its own steps;
 * the last step's button hands the purchase to the checkout.
 */
export function Walkthrough({
  id,
  label,
  price,
  steps,
  step,
  onStep,
  onClose,
  onFinish,
  payBlocked,
}: {
  id: PaidActionId;
  label: string;
  price: string;
  steps: WalkStep[];
  step: number;
  onStep: (step: number) => void;
  onClose: () => void;
  onFinish: () => void;
  payBlocked: string | null;
}) {
  const current = steps[step];
  const last = step === steps.length - 1;
  const ready = current.ready ?? true;

  return (
    <Dialog
      open
      onClose={onClose}
      themed
      eyebrow={current.eyebrow}
      title={current.title}
      footer={
        <>
          {step > 0 ? (
            <Button variant="ghost" icon={<ArrowLeftIcon size={16} />} onClick={() => onStep(step - 1)}>
              Back
            </Button>
          ) : (
            <Button variant="ghost" onClick={onClose}>
              Not now
            </Button>
          )}
          {last ? (
            <Button icon={<WalletIcon size={16} />} disabled={!ready || Boolean(payBlocked)} onClick={onFinish}>
              Continue to payment
            </Button>
          ) : (
            <Button icon={<ArrowRightIcon size={16} />} iconPosition="end" disabled={!ready} onClick={() => onStep(step + 1)}>
              Next
            </Button>
          )}
        </>
      }
    >
      <div className={styles.flow}>
        <div className={styles.flowHead}>
          <img src={ITEM_IMAGES[id]} alt="" width={960} height={640} />
          <div className={styles.flowItem}>
            <strong>{label}</strong>
            <span>{price}</span>
          </div>
          <ol className={styles.dots} aria-label={`Step ${step + 1} of ${steps.length}`}>
            {steps.map((item, index) => (
              <li key={item.title} data-on={index === step || undefined} data-done={index < step || undefined}>
                <span className="visually-hidden">
                  {index + 1}. {item.title}
                  {index === step ? ', current' : ''}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.flowBody} key={step}>
          {current.body}
        </div>

        {last && payBlocked ? (
          <p className={styles.blocked} role="status">
            <AlertIcon size={15} />
            {payBlocked}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
