'use client';

import Link from 'next/link';
import { Avatar, FactionBadge, PlayerName, RankBadge, Sheet, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { BanIcon, EyeIcon, GlassIcon, ImageIcon, LockIcon, RevolverIcon } from '@/components/ui/Icons';
import { IDENTITY_LABEL, RANK_LABEL, SKIN_LABEL } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { formatCredits, formatUsd } from '@/lib/format';
import { playerById } from '@/lib/frontier/mock';
import type { LoungeActions } from './LoungeScreen';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

export function PlayerSheet({ playerId, onClose, actions }: { playerId: string | null; onClose: () => void; actions: LoungeActions }) {
  const { peeksLeft, priceOf, state, isBlocked } = useFrontier();
  const { invites, inviteStatus, canvasUnlocked, now } = useLounge();
  const player = playerId && !isBlocked(playerId) ? playerById(playerId) : null;
  const drink = priceOf('DRINK');
  const invite = player ? invites.find((i) => i.playerId === player.id && i.direction === 'out') : undefined;
  const status = invite ? inviteStatus(invite) : null;
  const unlocked = player ? canvasUnlocked.includes(player.id) : false;

  return (
    <Sheet open={Boolean(player)} onClose={onClose} eyebrow="Player profile" title={player?.username ?? ''}>
      {player ? (
        <>
          <div className={styles.sheetHero} data-faction={player.faction}>
            <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={88} />
            <div className={f.stackSm}>
              <PlayerName name={player.username} verified={player.verified} yellowBellyUntil={state.yellowBelly[player.id]} now={now} />
              <div className={f.row}>
                <FactionBadge faction={player.faction} />
                <RankBadge rank={player.rank} />
              </div>
              <span className={f.fine}>
                <span className={f.onlineDot} data-online={player.online} aria-hidden="true" /> {player.online ? 'Online now' : 'Away from the bar'}
              </span>
            </div>
          </div>
          <p className={styles.quote}>“{player.status}”</p>

          <dl className={f.stats}>
            <div className={f.stat}>
              <dt>Rank</dt>
              <dd>{RANK_LABEL[player.rank]}</dd>
            </div>
            <div className={f.stat}>
              <dt>Renown</dt>
              <dd>{formatCredits(player.renown)}</dd>
            </div>
            <div className={f.stat}>
              <dt>Matchmaking</dt>
              <dd className={styles.small}>{IDENTITY_LABEL[player.identity]}</dd>
            </div>
            <div className={f.stat}>
              <dt>Avatar skin</dt>
              <dd className={styles.small}>{SKIN_LABEL[player.skin]}</dd>
            </div>
          </dl>

          <div className={styles.sheetActions}>
            <Button variant="secondary" icon={<EyeIcon size={16} />} onClick={() => actions.peek(player.id)} disabled={peeksLeft <= 0}>
              Flash peek · {peeksLeft} left
            </Button>
            {status === 'pending' ? (
              <p className={styles.inviteState} data-status="pending">
                <GlassIcon size={16} /> Drink sent · waiting for an answer
              </p>
            ) : status === 'accepted' ? (
              <p className={styles.inviteState} data-status="accepted">
                <GlassIcon size={16} /> Drink accepted · private room open
              </p>
            ) : (
              <Button icon={<GlassIcon size={16} />} onClick={() => actions.buyDrink(player.id)}>
                Buy This Outlaw a Drink · {formatUsd(drink.usdCents)}
              </Button>
            )}
            <Button
              variant="secondary"
              icon={unlocked ? <ImageIcon size={16} /> : <LockIcon size={16} />}
              onClick={() => actions.viewCanvas(player.id)}
            >
              {unlocked ? 'View Profile Canvas' : 'Profile Canvas (locked)'}
            </Button>
            <Link href={`/duels#challenge-${player.id}`} className={styles.linkButton}>
              <RevolverIcon size={16} /> Challenge to a duel
            </Link>
            <Button variant="ghost" icon={<BanIcon size={16} />} onClick={() => actions.block(player.id)} className={styles.blockButton}>
              Block {player.username}
            </Button>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}
