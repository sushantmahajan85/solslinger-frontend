'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { ArrowLeftIcon } from '@/components/ui/Icons';
import { WalletChip } from '@/components/wallet/WalletChip';
import { formatCredits } from '@/lib/format';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { RANK_LABEL } from '@/lib/frontier/config';
import { SceneBackdrop, useSceneInteraction } from './SceneFx';
import { navItemForPath } from './nav';
import styles from './AppShell.module.css';

/**
 * Frame for every Frontier room. Each room is a standalone page: the lobby is the only way in, so the
 * header carries a way back to it and nothing else for navigation.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, acBalance, summary } = useFrontier();
  const shellRef = useRef<HTMLDivElement>(null);
  const scene = pathname.split('/')[1] ?? '';
  const room = navItemForPath(pathname);
  const loungeFill = pathname.startsWith('/lounge') && !room?.locked;
  useSceneInteraction(shellRef);

  return (
    <div ref={shellRef} className={styles.shell} data-faction={me.faction} data-immersive>
      <SceneBackdrop scene={scene} />
      <header className={styles.header}>
        <div className={styles.headerRow}>
          <Link href="/lobby" className={styles.back} aria-label="Back to the saloon">
            <ArrowLeftIcon size={18} />
            <span className={styles.backText}>Saloon</span>
          </Link>
          <span className={styles.brand}>
            <BrandMark href={null} compact />
          </span>
          {room ? (
            <>
              <span className={styles.divider} aria-hidden="true" />
              <span className={styles.place}>
                <span className={styles.placeIcon} aria-hidden="true">
                  {room.icon}
                </span>
                {room.title}
              </span>
            </>
          ) : null}
          <div className={styles.headerEnd}>
            <span className={styles.credits}>
              <span className={styles.creditsAmount}>{summary ? `${formatCredits(acBalance)} AC` : 'Alpha Credits'}</span>
              <span className={styles.creditsRank}>{RANK_LABEL[me.rank]}</span>
            </span>
            <WalletChip />
          </div>
        </div>
      </header>

      <main className={`${styles.main} ${loungeFill ? styles.mainFill : ''}`} key={pathname}>
        {children}
      </main>
    </div>
  );
}
