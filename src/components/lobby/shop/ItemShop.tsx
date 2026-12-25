'use client';

/* eslint-disable @next/next/no-img-element -- item art is pre-sized WebP */

import { useCallback, useEffect, useState } from 'react';
import { Checkout } from '@/components/payment/Checkout';
import { ITEM_ICONS } from '@/components/payment/ItemArt';
import { CheckIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { PAID_ACTION_FALLBACK } from '@/lib/frontier/config';
import { formatUsd } from '@/lib/format';
import { useSandbox } from '@/lib/sandbox';
import { useSession } from '@/lib/session';
import type { PaidActionId, PaymentCatalog } from '@/lib/types';
import { DrinkFlow, MegaphoneFlow, PardonFlow, PossePassFlow } from './flows';
import type { FlowProps, Purchase } from './Walkthrough';
import styles from './Shop.module.css';

const NUDGE_KEY = 'solslinger.counter-seen';

/** Everything the lobby sells, left to right on the rail. */
const ITEMS: { id: PaidActionId; name: string; blurb: string; Flow: (props: FlowProps) => React.ReactNode }[] = [
  {
    id: 'POSSE_PASS',
    name: 'Posse Pass',
    blurb: 'One-time membership. Unlocks the Verified badge, the 12-image canvas, +5% daily points, higher drops and 15 teaser peeks a day.',
    Flow: PossePassFlow,
  },
  {
    id: 'SYNDICATE_PARDON',
    name: 'Pardon',
    blurb: 'Leave your faction and swear to another. A 90-day lock follows, and a Traitor Penalty hits the map.',
    Flow: PardonFlow,
  },
  {
    id: 'DRINK',
    name: 'Buy a Drink',
    blurb: 'A private bar invite. If they accept, you share a room and your hidden Profile Canvas.',
    Flow: DrinkFlow,
  },
  {
    id: 'MEGAPHONE_PIN',
    name: 'Megaphone Pin',
    blurb: 'Your message, pinned in gold at the top of the Live Lounge for 5 minutes.',
    Flow: MegaphoneFlow,
  },
];

/**
 * The lobby's counter: the four paid items on a rail at the left edge. Each opens a short walkthrough,
 * and the walkthrough's last step opens the shared checkout.
 */
export function ItemShop() {
  const { token, profile, setProfile } = useSession();
  const toast = useToast();
  const [catalog, setCatalog] = useState<PaymentCatalog | null>(null);
  // Fallback for an API without profile.pass: a settled pass receipt.
  const [paidPass, setPaidPass] = useState(false);
  // When the 90-day pardon lock ends, if one is running.
  const [pardonAt, setPardonAt] = useState<string | null>(null);
  const [open, setOpen] = useState<PaidActionId | null>(null);
  // Sandbox: purchases are simulated and unlock nothing (the switch is on the lobby's bottom bar).
  const [sandbox] = useSandbox();
  const [paying, setPaying] = useState<{ id: PaidActionId; purchase: Purchase } | null>(null);
  const passOwned = profile?.pass?.owned ?? paidPass;
  // The "Tap to buy" call-out shows until the player has opened any item once on this device.
  // The shop only renders in the browser (after the session loads), so storage can be read up front.
  const [nudge, setNudge] = useState(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(NUDGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const fetchBank = useCallback(async () => {
    if (!token) return null;
    const [{ payments }, nextCatalog, progression] = await Promise.all([
      api.payments(token),
      api.paymentCatalog(token),
      // Only for the pardon's 90-day lock; the shop still works if this cannot be read.
      api.progression(token).catch(() => null),
    ]);
    return {
      pardonAt: progression?.pardon.availableAt ?? null,
      catalog: nextCatalog,
      paidPass: payments.some((payment) => payment.action === 'POSSE_PASS' && payment.status === 'SETTLED'),
    };
  }, [token]);

  const load = useCallback(async () => {
    const next = await fetchBank().catch(() => null);
    if (!next) return;
    setCatalog(next.catalog);
    setPaidPass(next.paidPass);
    setPardonAt(next.pardonAt);
  }, [fetchBank]);

  useEffect(() => {
    let cancelled = false;
    fetchBank()
      .then((next) => {
        if (cancelled || !next) return;
        setCatalog(next.catalog);
        setPaidPass(next.paidPass);
        setPardonAt(next.pardonAt);
      })
      .catch(() => !cancelled && setCatalog(null));
    return () => {
      cancelled = true;
    };
  }, [fetchBank]);

  // A payment whose transfer went through while the connection was down: the API finds it on-chain by its memo.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .recheckPayments(token)
      .then(async ({ payments }) => {
        if (cancelled || !payments.length) return;
        toast.show({ tone: 'success', title: 'Earlier payment confirmed', message: payments.map((p) => p.label).join(', ') });
        await api
          .me(token)
          .then(({ profile: next }) => setProfile(next))
          .catch(() => undefined);
        await load();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token, toast, setProfile, load]);

  const actionOf = (id: PaidActionId) => catalog?.actions.find((action) => action.id === id) ?? null;

  const priceOf = (id: PaidActionId) => {
    const action = actionOf(id);
    const usd = formatUsd(action?.usdCents ?? PAID_ACTION_FALLBACK[id].usdCents);
    return action ? `${usd} · ${action.amount} ${catalog?.token.symbol ?? ''}`.trim() : usd;
  };

  /** Why this item cannot go on to payment right now, or null. */
  const blockedReason = (id: PaidActionId) => {
    if (!catalog) return 'The Bank is not answering right now. Try again in a moment.';
    if (!catalog.mode) return 'The counter is closed: paid actions are not switched on yet.';
    if (sandbox) {
      if (!catalog.sandbox) return 'Simulated payments are not available on this server.';
      return actionOf(id) ? null : 'This is not for sale yet.';
    }
    if (catalog.mode === 'mainnet' && id !== 'POSSE_PASS' && id !== 'SYNDICATE_PARDON') {
      return 'Only the Posse Pass and the Syndicate Pardon can be bought with $SLNGR for now.';
    }
    if (id === 'SYNDICATE_PARDON' && pardonAt && new Date(pardonAt) > new Date()) {
      const date = new Date(pardonAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      return `You switched factions recently. Your next pardon is available on ${date}.`;
    }
    if (!actionOf(id)) return 'This is not for sale yet.';
    return null;
  };

  const choose = (id: PaidActionId) => {
    if (nudge) {
      setNudge(false);
      try {
        localStorage.setItem(NUDGE_KEY, 'true');
      } catch {
        // Not remembered; the call-out simply shows again next visit.
      }
    }
    if (id === 'POSSE_PASS' && passOwned && !sandbox) {
      toast.show({
        tone: 'success',
        eyebrow: 'Posse Pass',
        title: 'You already ride with the posse',
        message: 'The Verified seal is on this wallet.',
      });
      return;
    }
    setOpen(id);
  };

  const openItem = ITEMS.find((item) => item.id === open);
  const payingAction = paying ? actionOf(paying.id) : null;

  return (
    <>
      <nav className={styles.rail} aria-label="The counter: things you can buy">
        <span className={styles.railTitle} aria-hidden="true">
          The Counter
        </span>
        <span className={styles.sparks} aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        {nudge ? (
          <span className={styles.callout} aria-hidden="true">
            Tap to buy
          </span>
        ) : null}
        <ul>
          {ITEMS.map((item, index) => {
            const owned = item.id === 'POSSE_PASS' && passOwned;
            return (
              <li key={item.id} style={{ '--i': index } as React.CSSProperties}>
                <button
                  type="button"
                  className={styles.item}
                  data-owned={owned || undefined}
                  aria-label={`${item.name}, ${owned ? 'owned' : priceOf(item.id)}`}
                  onClick={() => choose(item.id)}
                >
                  <span className={styles.icon}>
                    <img src={ITEM_ICONS[item.id]} alt="" width={192} height={192} />
                  </span>
                  <span className={styles.badge} aria-hidden="true">
                    {owned ? <CheckIcon size={10} /> : formatUsd(actionOf(item.id)?.usdCents ?? PAID_ACTION_FALLBACK[item.id].usdCents)}
                  </span>
                  {item.id === 'POSSE_PASS' && !owned ? (
                    <span className={styles.hot} aria-hidden="true">
                      Hot
                    </span>
                  ) : null}
                  <span className={styles.tip} aria-hidden="true">
                    {item.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {openItem ? (
        <openItem.Flow
          key={openItem.id}
          label={actionOf(openItem.id)?.label ?? PAID_ACTION_FALLBACK[openItem.id].label}
          price={priceOf(openItem.id)}
          payBlocked={blockedReason(openItem.id)}
          onClose={() => setOpen(null)}
          onPay={(purchase) => {
            setOpen(null);
            setPaying({ id: openItem.id, purchase });
          }}
        />
      ) : null}

      {paying && payingAction && catalog && token ? (
        <Checkout
          key={paying.id}
          action={payingAction}
          catalog={catalog}
          token={token}
          params={paying.purchase.params}
          description={ITEMS.find((item) => item.id === paying.id)?.blurb}
          context={paying.purchase.context}
          sandbox={sandbox}
          onClose={() => setPaying(null)}
          refresh={load}
          onSettled={(payment) => {
            if (sandbox) {
              // Nothing real changed: no pass, no pardon, no drink. The receipt is in the Bank's Sandbox list.
              toast.show({
                tone: 'info',
                eyebrow: 'Sandbox',
                title: `${payment.label} simulated`,
                message: 'No tokens moved and nothing was unlocked. See it under Bank, Receipts, Sandbox.',
              });
              return;
            }
            if (payment.action === 'POSSE_PASS') setPaidPass(true);
            paying.purchase.onSettled?.(payment);
          }}
        />
      ) : null}
    </>
  );
}
