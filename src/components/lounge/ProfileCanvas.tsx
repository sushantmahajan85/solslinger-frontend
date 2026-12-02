'use client';

/* eslint-disable @next/next/no-img-element -- scene art and portraits are pre-optimised */

import Link from 'next/link';
import { useState } from 'react';
import { Avatar, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { GlassIcon, LockIcon } from '@/components/ui/Icons';
import { LOUNGE } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { playerById } from '@/lib/frontier/mock';
import type { LoungeActions } from './LoungeScreen';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

const SCENES = [
  '/scene/saloon.webp',
  '/scene/card_table.webp',
  '/scene/hostess.webp',
  '/scene/train-east.webp',
  '/scene/slot-solslinger.webp',
  '/scene/round-table.png',
  '/scene/slot-dead-ringers.webp',
  '/scene/table-png.png',
];

const CAPTIONS = [
  'Last call at the Raven',
  'Aces and eights',
  'Gwen pours the good stuff',
  'Eastbound out of Copper Flats',
  'Solslinger cabinet',
  'The round table',
  'Dead Ringers',
  'Felt and lamplight',
];

interface Tile {
  src: string;
  caption: string;
  position: string;
}

/** Twelve canvas images: the owner's portrait first, then the saloon scenes in an order seeded by the owner. */
function canvasFor(seed: string, portrait: string | null, count: number): Tile[] {
  const offset = [...seed].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const tiles: Tile[] = [];
  if (portrait) tiles.push({ src: portrait, caption: 'Portrait', position: '50% 20%' });
  for (let i = 0; tiles.length < count; i++) {
    const index = (i + offset) % SCENES.length;
    tiles.push({ src: SCENES[index], caption: CAPTIONS[index], position: `${(i * 37 + offset) % 100}% ${(i * 53) % 100}%` });
  }
  return tiles;
}

export function ProfileCanvas({ actions, viewing, onView }: { actions: LoungeActions; viewing: string | 'me'; onView: (id: string | 'me') => void }) {
  const { me, posseOwned, players, characterBySlug } = useFrontier();
  const { canvasUnlocked, rooms } = useLounge();
  const [preview, setPreview] = useState<Tile | null>(null);
  const owner = viewing === 'me' ? null : playerById(viewing);
  const isOwner = viewing === 'me' || !owner;
  const unlocked = isOwner ? posseOwned : canvasUnlocked.includes(owner.id);
  const portrait = isOwner ? (me.character?.portrait.src ?? null) : (characterBySlug(owner.characterSlug)?.portrait.src ?? null);
  const tiles = canvasFor(isOwner ? me.walletAddress : owner.id, portrait, LOUNGE.canvasSlots);
  const viewers = rooms.length;
  const choices = players.filter((p) => canvasUnlocked.includes(p.id) || p.online);

  return (
    <div className={styles.canvasLayout}>
      <aside data-lit className={f.panel} aria-label="Choose a canvas">
        <h2 className={f.panelSubtitle}>Whose canvas?</h2>
        <ul className={styles.canvasPicker}>
          <li>
            <button type="button" aria-pressed={isOwner} onClick={() => onView('me')}>
              <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={30} />
              <span>My canvas</span>
              <span className={f.fine}>Owner view</span>
            </button>
          </li>
          {choices.map((player) => (
            <li key={player.id}>
              <button type="button" aria-pressed={viewing === player.id} onClick={() => onView(player.id)}>
                <Avatar slug={player.characterSlug} faction={player.faction} name={player.username} size={30} />
                <span>{player.username}</span>
                {canvasUnlocked.includes(player.id) ? (
                  <span className={styles.unlockedMini}>Unlocked</span>
                ) : (
                  <LockIcon size={14} />
                )}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className={f.stack} aria-labelledby="canvas-title">
        <div className={f.spread}>
          <div className={f.stackSm}>
            <p className={f.eyebrow}>{isOwner ? 'Owner view' : 'Visitor view'}</p>
            <h2 id="canvas-title" className={f.panelTitle}>
              {isOwner ? 'Your Profile Canvas' : `${owner.username}'s Profile Canvas`}
            </h2>
          </div>
          <span className={f.chip}>
            {LOUNGE.canvasSlots} slots · {isOwner ? (unlocked ? `visible to ${viewers} drink ${viewers === 1 ? 'partner' : 'partners'}` : 'locked') : unlocked ? 'access granted' : 'hidden'}
          </span>
        </div>

        {isOwner && !posseOwned ? (
          <div className={f.note}>
            The 12-image hidden canvas comes with the Posse Pass. <Link href="/profile#posse">Get the Posse Pass</Link> to open your gallery.
          </div>
        ) : null}
        {isOwner && posseOwned ? (
          <p className={f.note}>Hidden from everyone except outlaws who accepted a drink from you, or whose drink you accepted.</p>
        ) : null}
        {!isOwner && !unlocked ? (
          <div className={`${f.note} ${styles.lockedNote}`}>
            <span>
              This canvas opens when <strong>{owner.username}</strong> accepts a drink from you.
            </span>
            <Button icon={<GlassIcon size={16} />} onClick={() => actions.buyDrink(owner.id)}>
              Buy This Outlaw a Drink
            </Button>
          </div>
        ) : null}

        <ul className={styles.canvasGrid} data-deal>
          {tiles.map((tile, index) => {
            const visible = unlocked;
            return (
              <li key={`${tile.src}-${index}`} data-locked={!visible} data-owner={isOwner}>
                <button
                  type="button"
                  disabled={!visible}
                  onClick={() => setPreview(tile)}
                  aria-label={visible ? `Open image ${index + 1}: ${tile.caption}` : `Image ${index + 1}, locked`}
                >
                  <img src={tile.src} alt="" loading="lazy" style={{ objectPosition: tile.position }} />
                  {!visible ? (
                    <span className={styles.tileLock}>
                      <LockIcon size={18} />
                      <span>{index + 1}</span>
                    </span>
                  ) : isOwner ? (
                    <span className={styles.tileHidden}>
                      <LockIcon size={11} /> Hidden
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} eyebrow={isOwner ? 'Your canvas' : owner?.username} title={preview?.caption ?? ''}>
        {preview ? <img src={preview.src} alt={preview.caption} className={styles.previewImage} style={{ objectPosition: preview.position }} /> : null}
      </Dialog>
    </div>
  );
}
