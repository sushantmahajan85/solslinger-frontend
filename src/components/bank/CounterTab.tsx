'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BadgeIcon, FlagIcon, GlassIcon, MegaphoneIcon } from '@/components/ui/Icons';
import { StatePanel } from '@/components/ui/Status';
import { formatUsd } from '@/lib/format';
import type { PaidActionId, PaymentCatalog } from '@/lib/types';
import { PayDialog } from './PayDialog';
import { SplitBar } from './Split';
import type { BankData } from './useBankData';
import { WalletFunds } from './WalletFunds';
import styles from './Bank.module.css';

type Action = PaymentCatalog['actions'][number];

const BLURBS: Record<PaidActionId, string> = {
  POSSE_PASS: 'One-time membership. Its perks arrive with a later module.',
  SYNDICATE_PARDON: 'Switch faction. The switch arrives with a later module.',
  DRINK: 'Invite an outlaw to the bar. Private rooms arrive with a later module.',
  MEGAPHONE_PIN: 'Pin a golden message. The live lounge arrives with a later module.',
};

/** What lies inside each deposit box. */
const CONTENTS: Record<PaidActionId, React.ReactNode> = {
  POSSE_PASS: <BadgeIcon />,
  SYNDICATE_PARDON: <FlagIcon />,
  DRINK: <GlassIcon />,
  MEGAPHONE_PIN: <MegaphoneIcon />,
};

export function CounterTab({ data, token, refresh }: { data: BankData; token: string; refresh: () => Promise<void> }) {
  const { catalog } = data;
  const [selected, setSelected] = useState<Action | null>(null);

  if (!catalog.mode) {
    return <StatePanel title="The counter is closed" message="Paid actions are not switched on yet." />;
  }

  return (
    <>
      {catalog.mode === 'devnet' ? (
        <WalletFunds catalog={catalog} token={token} version={data.payments.length} />
      ) : (
        <p className={styles.banner}>
          Sandbox mode: signatures are simulated and no tokens move. 1 {catalog.token.symbol} = $
          {catalog.priceUsd.toFixed(2)}.
        </p>
      )}

      <div className={styles.products}>
        {catalog.actions.map((action, index) => (
          <article
            key={action.id}
            className={`${styles.box} ${action.id === 'POSSE_PASS' ? styles.featured : ''}`}
          >
            {action.id === 'POSSE_PASS' ? <span className={styles.featuredTag}>Featured</span> : null}
            <div className={styles.boxFront} aria-hidden="true">
              <span className={styles.inside}>{CONTENTS[action.id]}</span>
              <span className={styles.hatch}>
                <span className={styles.plateNo}>No. {index + 1}</span>
                <span className={styles.keyhole} />
              </span>
            </div>
            <div className={styles.boxBody}>
            <div className={styles.cardHead}>
              <h2 className={styles.productName}>{action.label}</h2>
              <span className={styles.usd}>{formatUsd(action.usdCents)}</span>
            </div>
            <p className={styles.blurb}>{BLURBS[action.id]}</p>
            <div className={styles.buyRow}>
              <strong className={styles.number}>
                {action.amount} {catalog.token.symbol}
              </strong>
              <Button onClick={() => setSelected(action)} aria-label={`Buy ${action.label}`}>
                Buy
              </Button>
            </div>
            </div>
          </article>
        ))}
      </div>

      <section className={styles.card} aria-labelledby="split-heading">
        <div className={styles.cardHead}>
          <h2 id="split-heading" className={styles.cardTitle}>
            Where every payment goes
          </h2>
          <span className={styles.fine}>Burn and swaps are simulated</span>
        </div>
        <SplitBar split={catalog.split} />
      </section>

      {selected ? (
        <PayDialog
          key={selected.id}
          action={selected}
          catalog={catalog}
          token={token}
          refresh={refresh}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
