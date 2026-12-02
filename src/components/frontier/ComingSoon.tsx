import Link from 'next/link';
import { LockIcon } from '@/components/ui/Icons';
import type { NavItem } from './nav';
import styles from './ComingSoon.module.css';

/** Shown when a locked module URL is opened directly. Does not mount that module's screen. */
export function ComingSoon({ item }: { item: NavItem }) {
  return (
    <div className={styles.page}>
      <p className={styles.badge}>
        <LockIcon size={14} />
        Coming soon
      </p>
      <h1 className={styles.title}>{item.title}</h1>
      <p className={styles.copy}>{item.comingSoon ?? 'This room is still being wired.'}</p>
      <div className={styles.actions}>
        <Link href="/bank" className={styles.primary}>
          Open the Bank
        </Link>
        <Link href="/lobby" className={styles.ghost}>
          Back to the saloon
        </Link>
      </div>
    </div>
  );
}
