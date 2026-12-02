'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { CloseIcon, MenuIcon } from '@/components/ui/Icons';
import { WalletChip } from '@/components/wallet/WalletChip';
import { formatCredits } from '@/lib/format';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { RANK_LABEL } from '@/lib/frontier/config';
import { SceneBackdrop, useSceneInteraction } from './SceneFx';
import { NAV_GROUPS, NAV_ITEMS, isActive } from './nav';
import { Avatar, VerifiedBadge } from './ui';
import styles from './AppShell.module.css';

/** Hamburger + slide-in drawer listing every module. Also mounted in the Bank header and the lobby HUD. */
export function FrontierMenu({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={[styles.menuButton, className].filter(Boolean).join(' ')}
        aria-label="Open the Frontier menu"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <MenuIcon size={18} />
        <span className={styles.menuText}>Menu</span>
      </button>
      <dialog
        ref={ref}
        className={styles.drawer}
        aria-label="Frontier menu"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === ref.current) setOpen(false);
        }}
      >
        {open ? (
          <div className={styles.drawerPanel}>
            <div className={styles.drawerHead}>
              <BrandMark href={null} compact />
              <button type="button" className={styles.drawerClose} aria-label="Close menu" onClick={() => setOpen(false)}>
                <CloseIcon size={18} />
              </button>
            </div>
            <p className={styles.drawerLabel}>The Bleeding Banks Territories</p>
            <nav aria-label="Frontier">
              <ul className={styles.drawerList}>
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={styles.drawerLink}
                      aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                    >
                      <span className={styles.drawerIcon}>{item.icon}</span>
                      <span>{item.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

/** Frame for the Frontier modules: header, module navigation, and a bottom bar on phones. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, acBalance, summary } = useFrontier();
  const shellRef = useRef<HTMLDivElement>(null);
  const scene = pathname.split('/')[1] ?? '';
  useSceneInteraction(shellRef);

  return (
    <div ref={shellRef} className={styles.shell} data-faction={me.faction} data-immersive>
      <SceneBackdrop scene={scene} />
      <header className={styles.header}>
        <div className={styles.headerRow}>
          <BrandMark href="/lobby" compact />
          <span className={styles.divider} aria-hidden="true" />
          <span className={styles.place}>The Bleeding Banks</span>
          <div className={styles.headerEnd}>
            <Link href="/bank" className={styles.credits} aria-label={`${formatCredits(acBalance)} Alpha Credits. Open the Bank`}>
              <span className={styles.creditsAmount}>{summary ? `${formatCredits(acBalance)} AC` : 'The Bank'}</span>
              <span className={styles.creditsRank}>{RANK_LABEL[me.rank]}</span>
            </Link>
            <WalletChip />
          </div>
        </div>
      </header>

      <div className={styles.body}>
        <aside className={styles.sidebar}>
          <nav className={styles.sideNav} aria-label="Modules">
            {NAV_GROUPS.map(({ group, items }) => (
              <div key={group} className={styles.sideGroup}>
                <p className={styles.sideHeading}>{group}</p>
                <ul>
                  {items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={styles.sideLink}
                        aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                        title={item.title}
                      >
                        <span className={styles.sideIcon}>{item.icon}</span>
                        <span className={styles.sideLabel}>{item.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <Link href="/profile" className={styles.sideCard} aria-label={`${me.username}, ${RANK_LABEL[me.rank]}. Open your profile`}>
            <Avatar slug={me.characterSlug} faction={me.faction} name={me.username} size={36} />
            <span className={styles.sideCardText}>
              <span className={styles.sideCardName}>
                {me.username}
                {me.verified ? <VerifiedBadge label={false} /> : null}
              </span>
              <span className={styles.sideCardMeta}>
                {RANK_LABEL[me.rank]} · {formatCredits(acBalance)} AC
              </span>
            </span>
          </Link>
        </aside>

        <main className={`${styles.main} ${pathname.startsWith('/lounge') ? styles.mainFill : ''}`} key={pathname}>
          {children}
        </main>
      </div>

      <nav className={styles.bottomNav} aria-label="Quick navigation">
        {NAV_ITEMS.filter((item) => item.primary).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={styles.bottomLink}
            aria-current={isActive(pathname, item.href) ? 'page' : undefined}
          >
            {item.icon}
            <span>{item.label}</span>
          </Link>
        ))}
        <FrontierMenu className={styles.bottomMore} />
      </nav>
    </div>
  );
}
