/* eslint-disable @next/next/no-img-element -- portrait is served pre-optimised by the API */
import Link from 'next/link';
import { OutlawIcon } from '@/components/ui/Icons';
import { WalletChip } from '@/components/wallet/WalletChip';
import type { Profile } from '@/lib/types';
import { CreditsChip } from './CreditsChip';
import styles from './Lobby.module.css';

export function ProfileBadge({ profile }: { profile: Profile }) {
  const { character, faction } = profile;
  if (!character || !faction) return null;
  return (
    <div className={styles.profile}>
      <div className={styles.identity}>
        <span className={styles.avatar}>
          <img src={character.portrait.srcSmall} alt="" width={432} height={592} />
        </span>
        <span className={styles.identityText}>
          <span className={styles.identityName}>{character.name}</span>
          <span className={styles.identityFaction}>
            <span className={styles.factionPip} aria-hidden="true" />
            {faction.name}
          </span>
        </span>
      </div>
      <CreditsChip />
      <Link href="/profile" className={styles.profileLink} aria-label="Open your profile" title="Your profile">
        <OutlawIcon size={20} />
        <span className={styles.creditsText}>
          <span className={styles.profileLinkLabel}>Profile</span>
          <span className={styles.creditsHint}>Your outlaw</span>
        </span>
      </Link>
      <WalletChip />
    </div>
  );
}
