'use client';

/* eslint-disable @next/next/no-img-element -- wallet icons are data URIs supplied by the adapter */

import { useWallet } from '@solana/wallet-adapter-react';
import { Connection } from '@solana/web3.js';
import { type CSSProperties, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { SPLIT_COLORS, SplitList } from '@/components/bank/Split';
import { Button, IconButton } from '@/components/ui/Button';
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExternalIcon,
  LockIcon,
  ShieldIcon,
  WalletIcon,
} from '@/components/ui/Icons';
import { api } from '@/lib/api';
import { explorerTxUrl, rpcFor } from '@/lib/config';
import { POSSE_PASS_BENEFITS } from '@/lib/frontier/config';
import { formatDateTime, formatUsd, shortAddress } from '@/lib/format';
import { useSession } from '@/lib/session';
import { confirmPayment, errorMessage, signPayment } from '@/lib/slingerPay';
import { isOnChain, type PaidActionId, type Payment, type PaymentCatalog } from '@/lib/types';
import { ItemArt } from './ItemArt';
import styles from './Checkout.module.css';

export type PayAction = PaymentCatalog['actions'][number];

type Stage = 'review' | 'signing' | 'confirming' | 'settled';
type Balance = { amount: string; amountBase: string } | null | undefined;
type Fix = 'connect' | 'faucet' | 'signin' | null;

export interface CheckoutProps {
  action: PayAction;
  catalog: PaymentCatalog;
  token: string;
  onClose: () => void;
  /** Re-reads whatever the caller shows (balances, receipts) once the payment settles. */
  refresh?: () => Promise<void>;
  onSettled?: (payment: Payment) => void;
  /** One line on what the player gets, under the item name. */
  description?: React.ReactNode;
  /** Extra detail under the item, for example who the drink is for. */
  context?: React.ReactNode;
  /** Replaces the item's artwork. */
  art?: React.ReactNode;
  /** Short list of what the item unlocks; the Posse Pass lists its benefits by default. */
  perks?: string[];
  /** What the purchase is for, sent with the quote (pardon target, drink recipient, pin message). */
  params?: Record<string, string>;
  /** Settle a simulated payment: no wallet, no tokens, nothing real changes, and the receipt is kept apart. */
  sandbox?: boolean;
}

const NETWORK = {
  mainnet: { label: 'Solana', tone: 'live' },
  devnet: { label: 'Solana Devnet', tone: 'test' },
  mock: { label: 'Sandbox', tone: 'sandbox' },
} as const;

const KIND: Record<PaidActionId, string> = {
  POSSE_PASS: 'Membership · One-time',
  SYNDICATE_PARDON: 'Faction · Pardon',
  DRINK: 'Lounge · Gift',
  MEGAPHONE_PIN: 'Lounge · Pin',
};

const STEPS: { stage: Exclude<Stage, 'review'>; title: string; detail: string }[] = [
  { stage: 'signing', title: 'Approve in wallet', detail: 'One transfer, signed by you' },
  { stage: 'confirming', title: 'Confirm on-chain', detail: 'Checked against Solana' },
  { stage: 'settled', title: 'Settle and split', detail: 'Recorded by the Bank' },
];
const ORDER: Stage[] = ['review', 'signing', 'confirming', 'settled'];

/** "12.5" with 6 decimals -> 12500000n. */
function toBase(amount: string, decimals: number) {
  const [whole = '0', fraction = ''] = amount.split('.');
  const scale = BigInt(10) ** BigInt(decimals);
  return BigInt(whole || '0') * scale + BigInt(fraction.padEnd(decimals, '0').slice(0, decimals) || '0');
}

const solText = (lamports: number) => `${Number((lamports / 1e9).toFixed(4))} SOL`;

function TokenCoin({ size = 28 }: { size?: number }) {
  return (
    <span className={styles.coin} style={{ '--coin': `${size}px` } as CSSProperties} aria-hidden="true">
      <img src="/brand/icon.png" alt="" width={size} height={size} />
    </span>
  );
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={styles.copy}
      title={value}
      aria-label={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => setCopied(true), () => undefined);
      }}
    >
      <span className={styles.mono}>{shortAddress(value)}</span>
      {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
      <span className="visually-hidden" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </button>
  );
}

/** The split as one thin bar, for the collapsed "where it goes" row. */
function SplitStrip({ split }: { split: PaymentCatalog['split'] }) {
  return (
    <span className={styles.strip} aria-hidden="true">
      {split.map((s) => (
        <span key={s.leg} style={{ width: `${s.bps / 100}%`, background: SPLIT_COLORS[s.leg] }} />
      ))}
    </span>
  );
}

/**
 * The checkout for every paid action in the app: see what you are buying, approve one transfer in the
 * wallet, watch it confirm on Solana, get a receipt. Signatures are saved before confirming, so a retry
 * never charges twice.
 */
export function Checkout({
  action,
  catalog,
  token,
  onClose,
  refresh,
  onSettled,
  description,
  context,
  art,
  perks,
  params,
  sandbox = false,
}: CheckoutProps) {
  const wallet = useWallet();
  const { profile, setProfile, signOut } = useSession();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const splitTriggerRef = useRef<HTMLButtonElement>(null);
  const splitPanelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const splitId = useId();

  const [stage, setStage] = useState<Stage>('review');
  const [error, setError] = useState<string | null>(null);
  // Kept after a failed confirmation so "try again" reuses the signature instead of charging again.
  const [signed, setSigned] = useState<{ paymentId: string; signature: string } | null>(null);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [balance, setBalance] = useState<Balance>(undefined);
  // SOL for the network fee, in lamports. undefined: still reading; null: the RPC did not answer.
  const [lamports, setLamports] = useState<number | null | undefined>(undefined);
  // Bumped after the faucet sends, so both balances are read again.
  const [fundsVersion, setFundsVersion] = useState(0);
  const [funding, setFunding] = useState(false);
  const [fundNote, setFundNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  // "Where it goes" opens as a flyout over the pane, so the popup never grows.
  // Kept as the stage it was opened in: the row is swapped out between review and receipt, and the flyout goes with it.
  const [splitOpenIn, setSplitOpenIn] = useState<Stage | null>(null);
  const [splitPlace, setSplitPlace] = useState<CSSProperties | null>(null);
  const splitOpen = splitOpenIn === stage;

  const mode = sandbox ? 'mock' : (catalog.mode ?? 'mock');
  const onChain = isOnChain(mode);
  const mainnet = mode === 'mainnet';
  const network = NETWORK[mode];
  const { symbol, decimals } = catalog.token;
  const busy = (stage === 'signing' || stage === 'confirming') && !error;
  const walletName = wallet.wallet?.adapter.name ?? 'your wallet';
  const walletIcon = wallet.wallet?.adapter.icon;
  const ownerKey = wallet.publicKey?.toBase58() ?? null;
  const owner = ownerKey ?? profile?.walletAddress ?? null;
  // The devnet faucet tops up test $SLNGR and fee SOL; the API mounts it only with demo tools on.
  const canFaucet = mode === 'devnet' && catalog.demoTools;
  const perkList = perks ?? (action.id === 'POSSE_PASS' ? POSSE_PASS_BENEFITS.map((b) => b.title) : []);

  // Native modal: the page behind is inert and focus stays inside.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      // Escape closes the open flyout first, the checkout only after.
      if (splitOpen) {
        setSplitOpenIn(null);
        splitTriggerRef.current?.focus();
      } else if (!busy) onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => dialog.removeEventListener('cancel', onCancel);
  }, [busy, onClose, splitOpen]);

  // Anchor the flyout to its row: above it when there is more room above, below otherwise.
  const placeSplit = useCallback(() => {
    const pane = paneRef.current;
    const trigger = splitTriggerRef.current;
    if (!pane || !trigger) return;
    // Room is measured in the pane; coordinates are relative to whatever the flyout is positioned in
    // (the pane on wide screens, the whole sheet on phones).
    const box = pane.getBoundingClientRect();
    const origin = (splitPanelRef.current?.offsetParent ?? pane).getBoundingClientRect();
    const row = trigger.getBoundingClientRect();
    const gap = 8;
    const edge = 12;
    const above = row.top - box.top - gap - edge;
    const below = box.bottom - row.bottom - gap - edge;
    const horizontal = { left: row.left - origin.left, width: row.width };
    setSplitPlace(
      above >= below
        ? { ...horizontal, bottom: origin.bottom - row.top + gap, maxHeight: above }
        : { ...horizontal, top: row.bottom - origin.top + gap, maxHeight: below },
    );
  }, []);

  useLayoutEffect(() => {
    if (!splitOpen) return;
    placeSplit();
    const onMove = () => placeSplit();
    // Closes on a press anywhere outside the flyout and its row.
    const onPress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (splitPanelRef.current?.contains(target) || splitTriggerRef.current?.contains(target)) return;
      setSplitOpenIn(null);
    };
    window.addEventListener('resize', onMove);
    document.addEventListener('scroll', onMove, true);
    document.addEventListener('pointerdown', onPress, true);
    return () => {
      window.removeEventListener('resize', onMove);
      document.removeEventListener('scroll', onMove, true);
      document.removeEventListener('pointerdown', onPress, true);
    };
  }, [splitOpen, placeSplit]);

  // What the wallet holds, so a short balance is caught before the wallet is opened.
  useEffect(() => {
    if (!onChain) return;
    let cancelled = false;
    api
      .tokenBalance(token)
      .then(({ balance: held }) => !cancelled && setBalance(held))
      .catch(() => !cancelled && setBalance(null));
    return () => {
      cancelled = true;
    };
  }, [onChain, token, fundsVersion]);

  // SOL for the network fee: a wallet with none cannot send the transfer at all.
  useEffect(() => {
    if (!onChain || !ownerKey) return;
    let cancelled = false;
    new Connection(rpcFor(mode), 'confirmed')
      .getBalance(wallet.publicKey!)
      .then((held) => !cancelled && setLamports(held))
      .catch(() => !cancelled && setLamports(null));
    return () => {
      cancelled = true;
    };
    // wallet.publicKey changes identity on every render of some adapters; its address is the real key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChain, ownerKey, fundsVersion]);

  // A running clock while the payment is in flight.
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  const elapsed = startedAt && now > startedAt ? Math.floor((now - startedAt) / 1000) : 0;

  const getTestFunds = async () => {
    setFunding(true);
    setFundNote(null);
    try {
      const sent = await api.demoFaucet(token);
      const parts = [
        sent.slinger ? `${sent.slinger.toLocaleString('en-US')} test ${symbol}` : null,
        sent.lamports ? `${sent.lamports / 1e9} devnet SOL` : null,
      ].filter(Boolean);
      setFundNote({ tone: 'ok', text: `Sent ${parts.join(' and ')} to your wallet.` });
      setError(null);
      setFundsVersion((v) => v + 1);
    } catch (err) {
      setFundNote({ tone: 'error', text: errorMessage(err) });
    } finally {
      setFunding(false);
    }
  };

  const connectWallet = async () => {
    setConnecting(true);
    try {
      await wallet.connect();
    } catch (err) {
      setFundNote({ tone: 'error', text: errorMessage(err) });
    } finally {
      setConnecting(false);
    }
  };

  const required = toBase(action.amount, decimals);
  const short = balance ? BigInt(balance.amountBase) < required : false;
  const noFee = lamports === 0;
  const [blocker, fix]: [string | null, Fix] = !onChain
    ? [null, null]
    : !wallet.publicKey
      ? [
          wallet.wallet
            ? `${walletName} is not connected.`
            : 'No wallet is connected. Reconnect from the wallet menu at the top.',
          wallet.wallet ? 'connect' : null,
        ]
      : profile?.walletAddress && ownerKey !== profile.walletAddress
        ? [
            `This wallet (${shortAddress(ownerKey ?? '')}) is not the one you signed in with (${shortAddress(profile.walletAddress)}).`,
            'signin',
          ]
        : short
          ? mainnet
            ? [`Not enough ${symbol}: you hold ${balance?.amount}, this costs ${action.amount}.`, null]
            : [`Not enough test ${symbol}: you hold ${balance?.amount}.`, canFaucet ? 'faucet' : null]
          : noFee
            ? [
                mainnet ? 'No SOL for the network fee. Add a little SOL first.' : 'No devnet SOL for the network fee.',
                canFaucet ? 'faucet' : null,
              ]
            : [null, null];
  // A failed payment that the faucet can fix (no test tokens or no fee SOL), before anything was signed.
  const errorFix: Fix = error && !signed && canFaucet && /faucet|devnet SOL/i.test(error) ? 'faucet' : null;

  const fixButton = (kind: Fix) =>
    kind === 'faucet' ? (
      <Button variant="secondary" loading={funding} loadingLabel="Sending" onClick={() => void getTestFunds()}>
        Get test {symbol}
      </Button>
    ) : kind === 'connect' ? (
      <Button variant="secondary" loading={connecting} loadingLabel="Connecting" onClick={() => void connectWallet()}>
        Connect {walletName}
      </Button>
    ) : kind === 'signin' ? (
      <Button variant="secondary" onClick={() => void signOut()}>
        Sign in with this wallet
      </Button>
    ) : null;

  const fundNotice = fundNote ? (
    <p className={fundNote.tone === 'ok' ? styles.success : styles.alert} role="status">
      {fundNote.tone === 'ok' ? <CheckIcon size={15} /> : <AlertIcon size={15} />}
      <span>{fundNote.text}</span>
    </p>
  ) : null;

  const pay = async () => {
    setError(null);
    setFundNote(null);
    if (!startedAt) {
      setStartedAt(Date.now());
      setNow(Date.now());
    }
    try {
      let current = signed;
      if (!current) {
        setStage('signing');
        const { payment } = await api.createPayment(token, action.id, params, { sandbox });
        const signature = await signPayment(payment, wallet, decimals);
        current = { paymentId: payment.id, signature };
        setSigned(current);
      }
      setStage('confirming');
      // About 90 s on mainnet (finalized blocks), 40 s elsewhere. A slower payment finishes on the next visit.
      const settled = await confirmPayment(token, current.paymentId, current.signature, {
        attempts: mainnet ? 45 : 20,
      });
      setReceipt(settled);
      setStage('settled');
      onSettled?.(settled);
      // The pass and the allegiance live on the profile: refresh it so every screen sees the change at once.
      if (settled.action === 'POSSE_PASS' || settled.action === 'SYNDICATE_PARDON') {
        await api
          .me(token)
          .then(({ profile: next }) => setProfile(next))
          .catch(() => undefined);
      }
      await refresh?.();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const backToReview = () => {
    setError(null);
    setStage('review');
    setStartedAt(0);
  };

  const legs = receipt?.legs ?? action.legs;
  const splitDetails = (
    <button
      ref={splitTriggerRef}
      type="button"
      className={styles.split}
      aria-expanded={splitOpen}
      aria-controls={splitOpen ? splitId : undefined}
      onClick={() => setSplitOpenIn((open) => (open === stage ? null : stage))}
    >
      <span>Where it goes</span>
      <SplitStrip split={catalog.split} />
    </button>
  );
  const splitFlyout = splitOpen ? (
    <div
      ref={splitPanelRef}
      id={splitId}
      role="region"
      aria-label="Where it goes"
      className={styles.flyout}
      style={splitPlace ?? { visibility: 'hidden' }}
    >
      <div className={styles.flyoutHead}>
        <span>Where it goes</span>
        <IconButton
          label="Close"
          className={styles.flyoutClose}
          onClick={() => {
            setSplitOpenIn(null);
            splitTriggerRef.current?.focus();
          }}
        >
          <CloseIcon size={14} />
        </IconButton>
      </div>
      <div className={styles.flyoutBody}>
        <SplitList split={catalog.split} legs={legs} symbol={symbol} />
        <p className={styles.fine}>
          {onChain ? 'Sent to the founder vault in one transfer.' : 'Simulated: no tokens leave your wallet.'} The Bank
          records this split; it is not executed on-chain.
        </p>
      </div>
    </div>
  ) : null;

  /* ---- Left: what is being bought ---- */
  const showcase = (
    <aside className={styles.showcase}>
      <div className={styles.artWrap}>
        {art ?? <ItemArt id={action.id} label={action.label} owned={stage === 'settled'} />}
      </div>
      <div className={styles.itemText}>
        <span className={styles.kind}>{KIND[action.id]}</span>
        <h2 id={titleId} className={styles.itemTitle}>
          {action.label}
        </h2>
        {description ? <p className={styles.itemDescription}>{description}</p> : null}
      </div>
      {context ? <div className={styles.context}>{context}</div> : null}
      {perkList.length ? (
        <ul className={styles.perks} aria-label="Included">
          {perkList.map((perk) => (
            <li key={perk}>
              <CheckIcon size={13} />
              {perk}
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );

  /* ---- Right, step 1: review ---- */
  const review = (
    <>
      <div className={styles.amount}>
        <TokenCoin size={44} />
        <div className={styles.amountMain}>
          <span className={styles.label}>You pay</span>
          <p className={styles.amountValue}>
            <strong>{action.amount}</strong>
            <span>{symbol}</span>
          </p>
        </div>
        <div className={styles.amountSide}>
          <strong>≈ {formatUsd(action.usdCents)}</strong>
          <span>
            1 {symbol} = ${catalog.priceUsd.toFixed(2)}
          </span>
        </div>
      </div>

      <div className={styles.transfer}>
        <div className={styles.party}>
          <span className={styles.partyIcon}>
            {walletIcon ? <img src={walletIcon} alt="" width={22} height={22} /> : <WalletIcon size={16} />}
          </span>
          <span className={styles.partyText}>
            <span className={styles.label}>From</span>
            <strong>{onChain ? (wallet.wallet?.adapter.name ?? 'Your wallet') : 'Your wallet'}</strong>
          </span>
          <span className={styles.partyEnd}>
            {owner ? <CopyValue value={owner} label="your wallet address" /> : <span className={styles.muted}>Not connected</span>}
            <span className={styles.partyMeta} data-short={short || noFee || undefined}>
              {!onChain
                ? 'Sandbox'
                : balance === undefined
                  ? 'Reading…'
                  : balance === null
                    ? 'Balance unavailable'
                    : `${balance.amount} ${symbol}`}
              {onChain && typeof lamports === 'number' ? ` · ${solText(lamports)}` : ''}
            </span>
          </span>
        </div>
        <span className={styles.flow} aria-hidden="true" />
        <div className={styles.party}>
          <span className={styles.partyIcon}>
            <TokenCoin size={22} />
          </span>
          <span className={styles.partyText}>
            <span className={styles.label}>To</span>
            <strong>{onChain ? 'Founder vault' : 'Studio treasury'}</strong>
          </span>
          <span className={styles.partyEnd}>
            {catalog.vaultAddress ? (
              <CopyValue value={catalog.vaultAddress} label="vault address" />
            ) : (
              <span className={styles.muted}>Not set</span>
            )}
            <span className={styles.partyMeta} data-ok>
              <ShieldIcon size={11} /> Official
            </span>
          </span>
        </div>
      </div>

      <div className={styles.meta}>
        <span>Network fee</span>
        <strong>{onChain ? 'Paid in SOL by your wallet' : 'None'}</strong>
      </div>

      {splitDetails}

      {blocker ? (
        <div className={styles.alert} role="alert">
          <AlertIcon size={15} />
          <span>{blocker}</span>
          {fix ? <div className={styles.fix}>{fixButton(fix)}</div> : null}
        </div>
      ) : (
        fundNotice
      )}

      <footer className={styles.footer}>
        <Button size="lg" fullWidth icon={<WalletIcon size={18} />} disabled={Boolean(blocker)} onClick={() => void pay()}>
          {sandbox ? `Simulate ${symbol} Payment (Sandbox)` : `Pay ${action.amount} ${symbol}`}
        </Button>
        <p className={styles.assure}>
          <LockIcon size={11} />
          {onChain ? `One transfer, approved in ${walletName}. Nothing moves until you do.` : 'Simulated: no tokens leave your wallet.'}
        </p>
      </footer>
    </>
  );

  /* ---- Right, steps 2 and 3: in flight ---- */
  const current = STEPS.findIndex((step) => step.stage === stage);
  const headline = error
    ? 'Payment not completed'
    : stage === 'signing'
      ? onChain
        ? `Approve in ${walletName}`
        : 'Signing the sandbox payment'
      : mainnet
        ? 'Confirming on Solana'
        : onChain
          ? 'Confirming on devnet'
          : 'Verifying';
  const subline = error
    ? null
    : stage === 'signing'
      ? onChain
        ? `Check your wallet and approve ${action.amount} ${symbol}.`
        : 'No tokens move in the sandbox.'
      : mainnet
        ? 'Waiting for a finalized block, usually 15 to 30 seconds.'
        : 'This takes a few seconds.';

  const progress = (
    <div className={styles.progress}>
      <div className={styles.progressHead}>
        <div className={styles.orb} data-state={error ? 'failed' : stage}>
          <span className={styles.orbRing} aria-hidden="true" />
          {error ? <AlertIcon size={24} /> : stage === 'signing' ? <WalletIcon size={24} /> : <ShieldIcon size={24} />}
        </div>
        <div className={styles.progressText}>
          <h3 className={styles.headline}>{headline}</h3>
          {subline ? <p className={styles.subline}>{subline}</p> : null}
        </div>
      </div>

      <ol className={styles.timeline} aria-live="polite">
        {STEPS.map((step, index) => {
          const done = index < current;
          const state = done ? 'done' : index === current ? (error ? 'failed' : 'active') : 'waiting';
          return (
            <li key={step.stage} data-state={state}>
              <span className={styles.dot}>{done ? <CheckIcon size={13} /> : state === 'failed' ? '!' : index + 1}</span>
              <span className={styles.stepText}>
                <strong>{step.title}</strong>
                <span>{state === 'active' && elapsed ? `${step.detail} · ${elapsed}s` : step.detail}</span>
              </span>
              <span className="visually-hidden">: {state}</span>
            </li>
          );
        })}
      </ol>

      {error ? (
        <div className={styles.alert} role="alert">
          <AlertIcon size={15} />
          <span>
            {error}
            {signed
              ? mainnet
                ? ' Your payment is saved and will finish on its own; trying again will not charge you twice.'
                : ' Your signature is saved; trying again will not charge you twice.'
              : ''}
          </span>
          {errorFix ? <div className={styles.fix}>{fixButton(errorFix)}</div> : null}
        </div>
      ) : null}
      {error ? fundNotice : null}

      {signed && onChain ? (
        <a className={styles.explorer} href={explorerTxUrl(signed.signature, mode)} target="_blank" rel="noreferrer">
          View transaction <ExternalIcon size={13} />
        </a>
      ) : null}

      <footer className={styles.footer}>
        {error ? (
          <div className={styles.actions}>
            {signed ? (
              <Button variant="ghost" onClick={onClose}>
                Close
              </Button>
            ) : (
              <Button variant="ghost" icon={<ArrowLeftIcon size={16} />} onClick={backToReview}>
                Back
              </Button>
            )}
            <Button onClick={() => void pay()}>Try again</Button>
          </div>
        ) : (
          <p className={styles.assure}>
            <LockIcon size={11} />
            Keep this window open until the payment settles.
          </p>
        )}
      </footer>
    </div>
  );

  /* ---- Right, done: receipt ---- */
  const done = receipt ? (
    <div className={styles.progress}>
      <div className={styles.progressHead}>
        <div className={styles.check}>
          <CheckIcon size={28} />
        </div>
        <div className={styles.progressText}>
          <h3 className={styles.headline}>Payment complete</h3>
          <p className={styles.subline}>{action.label} is yours.</p>
        </div>
      </div>

      <dl className={styles.rows}>
        <div>
          <dt>Paid</dt>
          <dd>
            {receipt.amount} {symbol} <span>({formatUsd(receipt.usdCents)})</span>
          </dd>
        </div>
        <div>
          <dt>Network</dt>
          <dd>{network.label}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDateTime(receipt.settledAt ?? receipt.createdAt)}</dd>
        </div>
        {receipt.txSignature ? (
          <div>
            <dt>{isOnChain(receipt.mode) ? 'Transaction' : 'Tx hash (mock)'}</dt>
            <dd>
              <CopyValue value={receipt.txSignature} label="transaction signature" />
            </dd>
          </div>
        ) : null}
      </dl>

      {splitDetails}

      <footer className={styles.footer}>
        <Button size="lg" fullWidth onClick={onClose}>
          Done
        </Button>
        {receipt.txSignature ? (
          <a className={styles.explorer} href={explorerTxUrl(receipt.txSignature, receipt.mode)} target="_blank" rel="noreferrer">
            {isOnChain(receipt.mode) ? 'View on Solana Explorer' : 'View on Solana Explorer (mock)'}{' '}
            <ExternalIcon size={13} />
          </a>
        ) : null}
      </footer>
    </div>
  ) : null;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onClose();
      }}
    >
      <div className={styles.panel} data-stage={stage} data-error={error ? true : undefined}>
        {showcase}

        <section ref={paneRef} className={styles.pane} aria-label="Payment">
          <header className={styles.top}>
            <span className={styles.secure}>
              <LockIcon size={12} />
              {stage === 'settled' ? 'Receipt' : 'Secure checkout'}
            </span>
            <span className={styles.network} data-tone={network.tone}>
              <span className={styles.networkDot} aria-hidden="true" />
              {network.label}
            </span>
            <IconButton label="Close" onClick={onClose} disabled={busy} className={styles.close}>
              <CloseIcon size={18} />
            </IconButton>
          </header>

          <div className={styles.meter} aria-hidden="true">
            <span style={{ width: `${(ORDER.indexOf(stage) / (ORDER.length - 1)) * 100}%` }} />
          </div>

          <div className={styles.body} key={stage === 'review' ? 'review' : stage === 'settled' ? 'done' : 'progress'}>
            {stage === 'review' ? review : stage === 'settled' ? done : progress}
          </div>
          {splitFlyout}
        </section>
      </div>
    </dialog>
  );
}
