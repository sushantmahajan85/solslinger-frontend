/* eslint-disable @next/next/no-img-element -- item art is pre-sized WebP from scripts/prepare-item-art.mjs */

import { CheckIcon } from '@/components/ui/Icons';
import type { PaidActionId } from '@/lib/types';
import styles from './ItemArt.module.css';

/** Artwork for every paid item (npm run items rebuilds these from assets-source/items). */
export const ITEM_IMAGES: Record<PaidActionId, string> = {
  POSSE_PASS: '/items/posse-pass.webp',
  SYNDICATE_PARDON: '/items/syndicate-pardon.webp',
  DRINK: '/items/drink.webp',
  MEGAPHONE_PIN: '/items/megaphone-pin.webp',
};

/** Square, trimmed versions of the same art, for game-style item icons. */
export const ITEM_ICONS = Object.fromEntries(
  Object.entries(ITEM_IMAGES).map(([id, src]) => [id, src.replace('/items/', '/items/icons/')]),
) as Record<PaidActionId, string>;

/** The picture of what is being bought. `owned` stamps it once the payment settles. */
export function ItemArt({ id, label, owned = false }: { id: PaidActionId; label: string; owned?: boolean }) {
  return (
    <div className={styles.art} data-owned={owned || undefined}>
      <img src={ITEM_IMAGES[id]} alt={label} width={960} height={640} />
      {owned ? (
        <span className={styles.stamp}>
          <CheckIcon size={14} />
          Yours
        </span>
      ) : null}
    </div>
  );
}
