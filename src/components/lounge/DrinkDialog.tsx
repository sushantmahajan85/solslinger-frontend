'use client';

import { Avatar, FactionBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Pick } from '@/components/payment/Pick';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { playerById } from '@/lib/frontier/mock';
import { formatUsd } from '@/lib/format';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

/** Step 1 of the drink flow: say what the $2 buys, then hand over to the shared payment dialog. */
export function DrinkDialog({ playerId, onClose, onSent }: { playerId: string; onClose: () => void; onSent: () => void }) {
  const { priceOf, pay } = useFrontier();
  const { inviteForDrink } = useLounge();
  const toast = useToast();
  const player = playerById(playerId);
  const price = priceOf('DRINK');
  if (!player) return null;

  const confirm = () => {
    onClose();
    pay('DRINK', {
      context: (
        <Pick
          label="Drink for"
          media={<Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={40} />}
          title={player.username}
          detail="Private bar invite"
        />
      ),
      onSettled: () => {
        inviteForDrink(player.id);
        toast.show({ tone: 'success', eyebrow: 'Drink sent', title: `Invite on its way to ${player.username}`, message: 'Track it under Private Rooms.' });
        onSent();
      },
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      eyebrow={`Buy This Outlaw a Drink · ${formatUsd(price.usdCents)}`}
      title={`A round for ${player.username}?`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={confirm}>Continue to payment</Button>
        </>
      }
    >
      <div className={styles.drinkHero} data-faction={player.faction}>
        <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={64} />
        <div className={f.stackSm}>
          <strong>{player.username}</strong>
          <FactionBadge faction={player.faction} />
        </div>
      </div>
      <ul className={f.ruleList}>
        <li>
          <span>They get a private bar invite they can accept or decline.</span>
        </li>
        <li>
          <span>
            If they accept, a <strong>1-to-1 private room</strong> opens and their <strong>Profile Canvas</strong> unlocks for you.
          </span>
        </li>
        <li>
          <span>Unanswered invites expire after {Math.round(LOUNGE.drinkInviteTtlMs / 60_000)} minutes.</span>
        </li>
      </ul>
      <p className={f.prototype}>Prototype: the recipient&apos;s answer is simulated a few seconds after payment.</p>
    </Dialog>
  );
}
