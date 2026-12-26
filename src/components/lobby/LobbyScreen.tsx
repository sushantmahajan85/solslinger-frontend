'use client';

/* eslint-disable @next/next/no-img-element -- scene art is pre-optimised and must keep exact geometry */

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { useJourneyGuard, useSession } from '@/lib/session';
import { usePointerParallax } from '@/lib/usePointerParallax';
import { MusicToggle } from './audio/MusicToggle';
import { useLobbyMusic } from './audio/useLobbyMusic';
import { LobbyNode } from './LobbyNode';
import { LOBBY_NODES, type LobbyNodeId } from './lobbyNodes';
import { ProfileBadge } from './ProfileBadge';
import { SandboxToggle } from './SandboxToggle';
import { ItemShop } from './shop/ItemShop';
import styles from './Lobby.module.css';

// Lantern centres in the saloon artwork, as % of the stage.
const LANTERNS: [number, number][] = [
  [14.6, 21],
  [34.4, 26.5],
  [65.9, 26.5],
  [85.7, 20.5],
];

// Slot cabinets in the left corridor; the sprite height is its intrinsic pixel height.
const CABINETS = [
  { src: '/scene/slot-dead-ringers.webp', height: 868, className: styles.slotBack },
  { src: '/scene/slot-solslinger.webp', height: 879, className: styles.slotFront },
];

export function LobbyScreen() {
  const allowed = useJourneyGuard('lobby');
  const { profile } = useSession();
  const toast = useToast();
  const router = useRouter();
  const [active, setActive] = useState<LobbyNodeId | null>(null);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  const viewportRef = useRef<HTMLDivElement>(null);
  const ready = allowed && Boolean(profile?.faction && profile.character);
  usePointerParallax(viewportRef, ready);
  const music = useLobbyMusic(ready);

  // Portrait screens swipe across the room: start in the middle, and stay there when the screen turns.
  const roomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const room = roomRef.current;
    if (!ready || !room) return;
    const centre = () => {
      room.scrollLeft = (room.scrollWidth - room.clientWidth) / 2;
    };
    centre();
    window.addEventListener('resize', centre);
    return () => window.removeEventListener('resize', centre);
  }, [ready]);

  if (!ready || !profile?.faction || !profile.character) {
    return (
      <div className={styles.pending}>
        <Spinner size={22} label="Loading" />
      </div>
    );
  }

  // Fade the room in only once the background and hostess are decoded; cached images may
  // already be complete before React attaches onLoad, so check on mount as well.
  const track = (key: string) => ({
    onLoad: () => setLoaded((set) => new Set(set).add(key)),
    ref: (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0 && !loaded.has(key)) setLoaded((set) => new Set(set).add(key));
    },
  });
  const firstName = profile.character.name.split(' ')[0];

  return (
    <div ref={viewportRef} className={styles.viewport} data-faction={profile.faction.themeKey}>
      <h1 className="visually-hidden">The Bloody Raven</h1>

      <div ref={roomRef} className={styles.room}>
        <div className={`${styles.stage} ${loaded.size >= 2 ? styles.ready : ''}`}>
          {/* The art box overhangs the stage so the blur's soft edge falls outside the visible frame. */}
          <div className={styles.artBox}>
            <div className={styles.background} aria-hidden="true">
              <img src="/scene/saloon.webp" alt="" width={1920} height={1080} fetchPriority="high" {...track('saloon')} />
            </div>
            <div className={styles.wings} aria-hidden="true">
              <img src="/scene/saloon.webp" alt="" width={1920} height={1080} className={styles.wingLeft} />
              <img src="/scene/saloon.webp" alt="" width={1920} height={1080} className={styles.wingRight} />
            </div>
            <div className={styles.lighting} aria-hidden="true" />
            {/* Warm light pooling under the saloon's lanterns, flickering independently. */}
            <div className={styles.lanterns} aria-hidden="true">
              {LANTERNS.map(([x, y], i) => (
                <span key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -1.3}s` }} />
              ))}
            </div>

            {/* The cabinets are fixed to the corridor; the well is cut at the counter so its lip covers their bases. */}
            <div className={styles.slotGlow} aria-hidden="true" />
            <div className={styles.slotWell} aria-hidden="true">
              <div className={styles.slotSprites} data-active={active === 'slots' || undefined}>
                {CABINETS.map((cabinet) => (
                  <div
                    key={cabinet.src}
                    className={`${styles.cabinet} ${cabinet.className}`}
                    style={{ '--sprite': `url(${cabinet.src})` } as React.CSSProperties}
                  >
                    <img src={cabinet.src} alt="" width={560} height={cabinet.height} />
                  </div>
                ))}
              </div>
            </div>
            {CABINETS.map((cabinet) => (
              <div key={cabinet.src} className={`${styles.slotReflection} ${cabinet.className}`} aria-hidden="true">
                <img src={cabinet.src} alt="" width={560} height={cabinet.height} />
              </div>
            ))}

            <div className={styles.tableWell} data-active={active === 'blackjack' || undefined} aria-hidden="true">
              <div className={styles.tableReflection}>
                <img src="/scene/round-table.png" alt="" width={1774} height={887} />
              </div>
              <div className={styles.cardTable}>
                <img src="/scene/round-table.png" alt="" width={1774} height={887} />
              </div>
            </div>

            {/* Gwen stands behind the bar: the well is cut at the counter top, so the counter hides her legs. */}
            <div className={styles.hostessWell} aria-hidden="true">
              <img
                src="/scene/hostess.webp"
                alt=""
                width={1200}
                height={1600}
                className={styles.hostess}
                data-active={active === 'social' || undefined}
                fetchPriority="high"
                {...track('hostess')}
              />
            </div>

            <nav className={styles.nodes} aria-label="Saloon stations">
              {LOBBY_NODES.map((node) => (
                <LobbyNode
                  key={node.id}
                  node={node}
                  active={active === node.id}
                  onActiveChange={(isActive) => setActive((current) => (isActive ? node.id : current === node.id ? null : current))}
                  onActivate={() =>
                    node.href
                      ? router.push(node.href)
                      : toast.show({
                          tone: 'coming-soon',
                          eyebrow: 'Coming soon',
                          title: node.label,
                          message: node.comingSoon,
                          duration: 5200,
                        })
                  }
                />
              ))}
            </nav>
          </div>
        </div>
      </div>

      <ItemShop />

      <header className={styles.hud}>
        <div className={styles.place}>
          <BrandMark href={null} compact />
          <span className={styles.placeDivider} aria-hidden="true" />
          <span className={styles.placeName}>The Bloody Raven</span>
        </div>
        <ProfileBadge profile={profile} />
      </header>

      <div className={styles.footerBar}>
        <MusicToggle status={music.status} onToggle={() => void music.toggle()} />
        <SandboxToggle />
        <p className={styles.hint}>
          Welcome in, {firstName}. The Bank is open. Other stations are still being wired.
        </p>
        <span className={styles.swipeHint} aria-hidden="true">
          Swipe to look around
        </span>
      </div>
    </div>
  );
}
