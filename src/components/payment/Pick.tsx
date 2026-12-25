import styles from './Pick.module.css';

/**
 * What the player chose before paying (the outlaw they will ride as, who the drink is for, the pinned
 * message), shown under the item in the checkout for the whole payment, receipt included.
 */
export function Pick({
  label = 'Your pick',
  media,
  title,
  detail,
}: {
  label?: string;
  /** A portrait, avatar or icon. */
  media?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <div className={styles.pick}>
      {media ? <span className={styles.media}>{media}</span> : null}
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        <strong className={styles.title}>{title}</strong>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
    </div>
  );
}
