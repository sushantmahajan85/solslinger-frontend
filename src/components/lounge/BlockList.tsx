'use client';

import { useState } from 'react';
import { Avatar, ConfirmDialog, EmptyState, FactionBadge, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { BanIcon, ShieldIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { playerById } from '@/lib/frontier/mock';
import type { LoungeActions } from './LoungeScreen';
import styles from './Lounge.module.css';

export function BlockList({ actions }: { actions: LoungeActions }) {
  const { state, players, unblock } = useFrontier();
  const toast = useToast();
  const [pick, setPick] = useState('');
  const [unblockId, setUnblockId] = useState<string | null>(null);
  const blocked = state.blocked.map(playerById).filter((p) => p !== undefined);
  const target = unblockId ? playerById(unblockId) : null;

  return (
    <div className={styles.blockLayout}>
      <section data-lit className={f.panel} aria-labelledby="blocked-title">
        <div className={f.panelHead}>
          <h2 id="blocked-title" className={f.panelSubtitle}>
            Blocked players
          </h2>
          <span className={f.chip}>{blocked.length} blocked</span>
        </div>
        {blocked.length ? (
          <ul className={styles.blockedList}>
            {blocked.map((player) => (
              <li key={player.id}>
                <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={36} />
                <div className={styles.inviteBody}>
                  <strong>{player.username}</strong>
                  <FactionBadge faction={player.faction} compact />
                </div>
                <Button variant="secondary" onClick={() => setUnblockId(player.id)}>
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<ShieldIcon size={20} />} title="Your block list is empty" message="Blocked players vanish from your lounge, directory, invites and duels — and you from theirs." />
        )}
      </section>

      <section data-lit className={f.panel} aria-labelledby="block-new-title">
        <h2 id="block-new-title" className={f.panelSubtitle}>
          Block a player
        </h2>
        <p className={f.fine}>Blocking is mutual: neither of you will see the other anywhere in the Territories.</p>
        <div className={f.field}>
          <span className={f.fieldLabel}>Player</span>
          <Select
            value={pick}
            onChange={setPick}
            placeholder="Choose a player…"
            aria-label="Player"
            options={players.map((p) => ({ value: p.id, label: p.username }))}
          />
        </div>
        <Button
          variant="secondary"
          icon={<BanIcon size={16} />}
          disabled={!pick}
          onClick={() => {
            actions.block(pick);
            setPick('');
          }}
        >
          Block player
        </Button>
      </section>

      <ConfirmDialog
        open={Boolean(target)}
        eyebrow="Block list"
        title={`Unblock ${target?.username ?? ''}?`}
        confirmLabel="Unblock"
        onClose={() => setUnblockId(null)}
        onConfirm={() => {
          if (unblockId) unblock(unblockId);
          toast.show({ tone: 'success', title: `${target?.username} is unblocked`, message: 'You can see each other again.' });
          setUnblockId(null);
        }}
      >
        <p>You and {target?.username} will see each other again in the lounge, directory, invites, duels and leaderboards.</p>
      </ConfirmDialog>
    </div>
  );
}
