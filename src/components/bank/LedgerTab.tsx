import { formatCredits, formatDateTime } from '@/lib/format';
import type { LedgerEntry } from '@/lib/types';
import type { BankData } from './useBankData';
import styles from './Bank.module.css';

const ENTRY_LABELS: Record<LedgerEntry['type'], string> = {
  SIGNUP_GRANT: 'Signup grant',
  WELCOME_BONUS: 'Welcome bonus',
  DAILY_DROP: 'Daily drop',
};

export function LedgerTab({ data }: { data: BankData }) {
  return (
    <div className={styles.tableCard}>
      <table className={styles.table}>
        <caption className="visually-hidden">Alpha Credits ledger, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Entry</th>
            <th scope="col">When</th>
            <th scope="col">Reference</th>
            <th scope="col" className={styles.right}>
              Amount
            </th>
            <th scope="col" className={styles.right}>
              Balance after
            </th>
          </tr>
        </thead>
        <tbody>
          {data.ledger.map((entry) => (
            <tr key={entry.id}>
              <th scope="row">{ENTRY_LABELS[entry.type] ?? entry.type}</th>
              <td data-label="When">{formatDateTime(entry.createdAt)}</td>
              <td data-label="Reference">{entry.reference}</td>
              <td data-label="Amount" className={`${styles.right} ${styles.number} ${entry.amount > 0 ? styles.credit : ''}`}>
                {entry.amount > 0 ? '+' : ''}
                {formatCredits(entry.amount)}
              </td>
              <td data-label="Balance after" className={`${styles.right} ${styles.number}`}>{formatCredits(entry.balanceAfter)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
