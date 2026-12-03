'use client';

import { useState } from 'react';
import { frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { MegaphoneIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatShortDuration } from '@/lib/frontier/hooks';
import { formatUsd } from '@/lib/format';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

function GoldenCard({ name, text, remaining }: { name: string; text: string; remaining?: string }) {
  return (
    <div className={styles.goldenCard}>
      <MegaphoneIcon size={18} />
      <div className={styles.pinnedBody}>
        <p className={styles.pinnedFrom}>{name} · Megaphone Pin</p>
        <p className={styles.pinnedText}>{text || 'Your message will be pinned here.'}</p>
      </div>
      {remaining ? <span className={`${styles.pinnedTime} ${f.mono}`}>{remaining}</span> : null}
    </div>
  );
}

export function Megaphone() {
  const { me, priceOf, pay } = useFrontier();
  const { activePin, now, refreshStatus } = useLounge();
  const toast = useToast();
  const [text, setText] = useState('');
  const price = priceOf('MEGAPHONE_PIN');
  const minutes = Math.round(LOUNGE.megaphoneDurationMs / 60_000);
  const mine = activePin?.from === 'me';

  const buy = () => {
    const message = text.trim();
    if (!message) return;
    pay('MEGAPHONE_PIN', {
      // Pins queue on the server: this one goes up as soon as the current one ends.
      params: { message },
      context: <GoldenCard name={me.username} text={message} remaining={`${minutes}m`} />,
      onSettled: () => {
        void refreshStatus();
        setText('');
        toast.show({
          tone: 'success',
          eyebrow: 'Megaphone Pin',
          title: activePin ? 'Your pin is in the queue' : 'Your message is pinned',
          message: `It stays at the top of the lounge for ${minutes} minutes${activePin ? ', right after the pin showing now' : ''}.`,
        });
      },
    });
  };

  return (
    <section data-lit className={`${f.panel} ${f.panelGold} ${styles.megaPanel}`} aria-labelledby="megaphone-title">
      <div className={f.panelHead}>
        <h2 id="megaphone-title" className={f.panelSubtitle}>
          Megaphone Pin
        </h2>
        <span className={`${f.chip} ${f.chipGold}`}>
          {formatUsd(price.usdCents)} · {minutes} min
        </span>
      </div>

      {mine && activePin ? (
        <>
          <GoldenCard name={`${me.username} (you)`} text={activePin.text} remaining={formatShortDuration(activePin.until - now)} />
          <p className={f.fine}>Your pin is live at the top of the lounge. You can pin again once it expires.</p>
        </>
      ) : (
        <>
          <p className={f.fine}>Pinned at the top of the saloon floor for everyone to see.</p>
          <label className={f.field}>
            <span className={styles.megaLabelRow}>
              <span className={f.fieldLabel}>Message</span>
              <span className={`${f.fine} ${f.number}`} data-near={text.length > LOUNGE.megaphoneMaxLength - 15}>
                {text.length}/{LOUNGE.megaphoneMaxLength}
              </span>
            </span>
            <textarea
              className={f.textarea}
              value={text}
              maxLength={LOUNGE.megaphoneMaxLength}
              onChange={(event) => setText(event.target.value)}
              placeholder="Shout it from the balcony…"
              rows={2}
            />
          </label>
          <GoldenCard name={me.username} text={text.trim()} remaining={`${minutes}m 00s`} />
          <Button fullWidth disabled={!text.trim()} onClick={buy}>
            Pin it · {formatUsd(price.usdCents)}
          </Button>
          {activePin ? <p className={f.fine}>Another pin is live; yours takes the top spot as soon as it settles.</p> : null}
        </>
      )}
    </section>
  );
}
