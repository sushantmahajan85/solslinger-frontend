'use client';

/* eslint-disable @next/next/no-img-element -- player photos come from short-lived signed links */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, frontierStyles as f } from '@/components/frontier/ui';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Select';
import { GlassIcon, ImageIcon, LockIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { IDENTITY_LABEL, LOUNGE, SKIN_LABEL, type AvatarSkin, type MatchIdentity } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import type { CanvasView } from '@/lib/types';
import type { LoungeActions } from './LoungeScreen';
import { useLounge } from './useLounge';
import styles from './Lounge.module.css';

const IDENTITIES: MatchIdentity[] = ['MALE', 'FEMALE', 'AMBIENT'];
const SKINS: AvatarSkin[] = ['MALE_GUNSLINGER', 'FEMALE_OUTLAW', 'DRIFTER_MASKED'];
const ACCEPT = 'image/jpeg,image/png,image/webp';

/** Picks a photo with the system file dialog and hands it over. */
function usePhotoPicker(onPick: (file: File) => void) {
  const input = useRef<HTMLInputElement>(null);
  const element = (
    <input
      ref={input}
      type="file"
      accept={ACCEPT}
      hidden
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) onPick(file);
      }}
    />
  );
  return { open: () => input.current?.click(), element };
}

/** The player's own lounge card: teaser photo for peeks, matchmaking identity and avatar skin. */
function LoungeCardSettings() {
  const { token } = useFrontier();
  const { status, refreshStatus } = useLounge();
  const toast = useToast();
  const [teaser, setTeaser] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTeaser = useCallback(() => {
    void api
      .myTeaser(token)
      .then(({ url }) => setTeaser(url))
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    loadTeaser();
  }, [loadTeaser]);

  const picker = usePhotoPicker(async (file) => {
    setBusy(true);
    try {
      const { url } = await api.uploadTeaser(token, file);
      setTeaser(url);
      await refreshStatus();
      toast.show({ tone: 'success', title: 'Teaser photo updated', message: 'Others see it for 6 seconds when they peek.' });
    } catch (err) {
      toast.show({ tone: 'error', title: 'Photo not uploaded', message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  });

  const save = async (change: { skin?: AvatarSkin; identity?: MatchIdentity }) => {
    try {
      await api.setIdentity(token, change);
      await refreshStatus();
    } catch (err) {
      toast.show({ tone: 'error', title: 'Not saved', message: (err as Error).message });
    }
  };

  return (
    <section data-lit className={`${f.panel} ${f.stackSm}`} aria-labelledby="lounge-card-title">
      <h2 id="lounge-card-title" className={f.panelSubtitle}>
        Your lounge card
      </h2>
      <div className={f.row}>
        {teaser ? (
          <img src={teaser} alt="Your public teaser" width={96} height={96} style={{ objectFit: 'cover', borderRadius: 8 }} />
        ) : (
          <span className={f.chip}>No teaser photo</span>
        )}
        <div className={f.stackSm}>
          <p className={f.fine}>One public teaser photo, shown for 6 seconds when someone peeks your avatar.</p>
          <div className={f.row}>
            <Button variant="secondary" loading={busy} onClick={picker.open}>
              {teaser ? 'Replace teaser' : 'Upload teaser'}
            </Button>
            {teaser ? (
              <Button
                variant="ghost"
                onClick={async () => {
                  await api.removeTeaser(token).catch(() => undefined);
                  setTeaser(null);
                  await refreshStatus();
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {picker.element}
      <div className={f.grid2}>
        <div className={f.field}>
          <span className={f.fieldLabel}>Matchmaking identity (used by directory filters)</span>
          <Select
            value={status?.identity ?? ''}
            onChange={(identity) => void save({ identity: identity as MatchIdentity })}
            placeholder="Choose…"
            aria-label="Matchmaking identity"
            options={IDENTITIES.map((id) => ({ value: id, label: IDENTITY_LABEL[id] }))}
          />
        </div>
        <div className={f.field}>
          <span className={f.fieldLabel}>Avatar skin (looks only)</span>
          <Select
            value={status?.skin ?? ''}
            onChange={(skin) => void save({ skin: skin as AvatarSkin })}
            placeholder="Choose…"
            aria-label="Avatar skin"
            options={SKINS.map((id) => ({ value: id, label: SKIN_LABEL[id] }))}
          />
        </div>
      </div>
    </section>
  );
}

export function ProfileCanvas({ actions, viewing, onView }: { actions: LoungeActions; viewing: string | 'me'; onView: (id: string | 'me') => void }) {
  const { me, token } = useFrontier();
  const { canvasUnlocked, rooms, players, playerById } = useLounge();
  const toast = useToast();
  const [canvas, setCanvas] = useState<CanvasView | null>(null);
  const [locked, setLocked] = useState(false);
  const [preview, setPreview] = useState<{ slot: number; url: string } | null>(null);
  const [slotBusy, setSlotBusy] = useState<number | null>(null);
  const pendingSlot = useRef<number | null>(null);
  const owner = viewing === 'me' ? null : (playerById(viewing) ?? null);
  const isOwner = viewing === 'me' || !owner;
  const choices = players.filter((p) => canvasUnlocked.includes(p.id) || p.online);
  const viewers = rooms.length;

  // The server decides: the owner always sees it, others only after the owner accepted their drink.
  const load = useCallback(() => {
    api
      .canvas(token, isOwner ? 'me' : owner!.id)
      .then((next) => {
        setCanvas(next);
        setLocked(false);
      })
      .catch(() => {
        setCanvas(null);
        setLocked(true);
      });
  }, [token, isOwner, owner]);

  useEffect(() => {
    load();
  }, [load]);

  const picker = usePhotoPicker(async (file) => {
    const slot = pendingSlot.current;
    if (!slot) return;
    setSlotBusy(slot);
    try {
      await api.uploadCanvas(token, slot, file);
      load();
    } catch (err) {
      toast.show({ tone: 'error', title: 'Photo not uploaded', message: (err as Error).message });
    } finally {
      setSlotBusy(null);
    }
  });

  const slots = canvas?.slots ?? LOUNGE.canvasSlots;
  const bySlot = new Map((canvas?.images ?? []).map((image) => [image.slot, image]));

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
                {canvasUnlocked.includes(player.id) ? <span className={styles.unlockedMini}>Unlocked</span> : <LockIcon size={14} />}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className={f.stack} aria-labelledby="canvas-title">
        {isOwner ? <LoungeCardSettings /> : null}
        <div className={f.spread}>
          <div className={f.stackSm}>
            <p className={f.eyebrow}>{isOwner ? 'Owner view' : 'Visitor view'}</p>
            <h2 id="canvas-title" className={f.panelTitle}>
              {isOwner ? 'Your Profile Canvas' : `${owner.username}'s Profile Canvas`}
            </h2>
          </div>
          <span className={f.chip}>
            {slots} slots ·{' '}
            {isOwner
              ? `visible to ${viewers} drink ${viewers === 1 ? 'partner' : 'partners'}`
              : locked
                ? 'hidden'
                : 'access granted'}
          </span>
        </div>

        {isOwner ? (
          <p className={f.note}>Hidden from everyone except outlaws whose drink you accepted. Tap an empty frame to add a photo.</p>
        ) : null}
        {!isOwner && locked ? (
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
          {Array.from({ length: slots }, (_, index) => index + 1).map((slot) => {
            const image = bySlot.get(slot);
            const hidden = !isOwner && locked;
            return (
              <li key={slot} data-locked={hidden} data-owner={isOwner}>
                <button
                  type="button"
                  disabled={hidden || (!image && !isOwner) || slotBusy === slot}
                  onClick={() => {
                    if (image) setPreview(image);
                    else if (isOwner) {
                      pendingSlot.current = slot;
                      picker.open();
                    }
                  }}
                  aria-label={
                    hidden ? `Image ${slot}, locked` : image ? `Open image ${slot}` : isOwner ? `Add a photo to frame ${slot}` : `Frame ${slot}, empty`
                  }
                >
                  {image && !hidden ? <img src={image.url} alt="" loading="lazy" /> : null}
                  {hidden ? (
                    <span className={styles.tileLock}>
                      <LockIcon size={18} />
                      <span>{slot}</span>
                    </span>
                  ) : !image ? (
                    <span className={styles.tileLock}>
                      <ImageIcon size={18} />
                      <span>{isOwner ? (slotBusy === slot ? 'Uploading…' : 'Add photo') : 'Empty'}</span>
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
        {picker.element}
      </section>

      <Dialog
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        eyebrow={isOwner ? 'Your canvas' : owner?.username}
        title={preview ? `Frame ${preview.slot}` : ''}
        footer={
          isOwner && preview ? (
            <Button
              variant="ghost"
              onClick={async () => {
                await api.removeCanvas(token, preview.slot).catch(() => undefined);
                setPreview(null);
                load();
              }}
            >
              Remove photo
            </Button>
          ) : null
        }
      >
        {preview ? <img src={preview.url} alt={`Frame ${preview.slot}`} className={styles.previewImage} /> : null}
      </Dialog>
    </div>
  );
}
