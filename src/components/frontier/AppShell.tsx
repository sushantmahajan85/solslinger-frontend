'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { CloseIcon, LockIcon, MenuIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { WalletChip } from '@/components/wallet/WalletChip';
import { formatCredits } from '@/lib/format';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { RANK_LABEL } from '@/lib/frontier/config';
import { SceneBackdrop, useSceneInteraction } from './SceneFx';
import { NAV_GROUPS, NAV_ITEMS, comingSoonNotice, isActive, navItemForPath, type NavItem } from './nav';
import { Avatar, VerifiedBadge } from './ui';
import styles from './AppShell.module.css';

function SoonBadge() {
  return (
    <span className={styles.soonBadge}>
      <LockIcon size={12} />
      Soon
    </span>
  );
}

function ModuleNavControl({
  item,
  pathname,
  className,
  iconClass,
  labelClass,
  label,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  className: string;
  iconClass?: string;
  labelClass?: string;
  label: string;
  onNavigate?: () => void;
}) {
  const toast = useToast();

  if (item.locked) {
    return (
      <button
        type="button"
        className={`${className} ${styles.lockedLink}`}
        aria-disabled="true"
        title={`${item.title} — Coming soon`}
        onClick={() => {
          toast.show(comingSoonNotice(item));
          onNavigate?.();
        }}
      >
        <span className={iconClass}>
          {item.icon}
          <span className={styles.lockMark} aria-hidden="true">
            <LockIcon size={10} />
          </span>
        </span>
        <span className={labelClass}>{label}</span>
        <SoonBadge />
      </button>
    );
  }

  return (
    <Link
      href={item.href}
      className={className}
      aria-current={isActive(pathname, item.href) ? 'page' : undefined}
      title={item.title}
      onClick={onNavigate}
    >
      <span className={iconClass}>{item.icon}</span>
      <span className={labelClass}>{label}</span>
    </Link>
  );
}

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
                    <ModuleNavControl
                      item={item}
                      pathname={pathname}
                      className={styles.drawerLink}
                      iconClass={styles.drawerIcon}
                      label={item.title}
                      onNavigate={() => setOpen(false)}
                    />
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
  const loungeFill = pathname.startsWith('/lounge') && !navItemForPath(pathname)?.locked;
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
                      <ModuleNavControl
                        item={item}
                        pathname={pathname}
                        className={styles.sideLink}
                        iconClass={styles.sideIcon}
                        labelClass={styles.sideLabel}
                        label={item.label}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          <div className={styles.sideCard} aria-label={`${me.username}, ${RANK_LABEL[me.rank]}`}>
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
          </div>
        </aside>

        <main className={`${styles.main} ${loungeFill ? styles.mainFill : ''}`} key={pathname}>
          {children}
        </main>
      </div>

      <nav className={styles.bottomNav} aria-label="Quick navigation">
        {NAV_ITEMS.filter((item) => item.primary).map((item) => (
          <ModuleNavControl
            key={item.href}
            item={item}
            pathname={pathname}
            className={styles.bottomLink}
            iconClass={styles.bottomIcon}
            label={item.locked ? 'Soon' : item.label}
          />
        ))}
        <FrontierMenu className={styles.bottomMore} />
      </nav>
    </div>
  );
}
