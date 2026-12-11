'use client';

import { useState } from 'react';
import { MedalGrid, PageHeader, Tabs, tabPanelProps, type TabDef } from '@/components/frontier/ui';
import { MEDALS } from '@/lib/frontier/config';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { Allegiance } from './Allegiance';
import { IntelArchive } from './IntelArchive';
import { PossePass } from './PossePass';
import { ProfileHeader } from './ProfileHeader';
import { RankProgression } from './RankProgression';
import styles from './Profile.module.css';

type Tab = 'overview' | 'posse' | 'allegiance' | 'archive' | 'medals';

const TAB_IDS: Tab[] = ['overview', 'posse', 'allegiance', 'archive', 'medals'];

const initialTab = (): Tab => {
  if (typeof window === 'undefined') return 'overview';
  const hash = window.location.hash.slice(1) as Tab;
  return TAB_IDS.includes(hash) ? hash : 'overview';
};

export function ProfileScreen() {
  const { posseOwned, medalProgress } = useFrontier();
  const [tab, setTab] = useState<Tab>(initialTab);
  const unlocked = MEDALS.filter((medal) => medalProgress[medal.id] >= medal.goal).length;

  const tabs: TabDef<Tab>[] = [
    { id: 'overview', label: 'Standing' },
    { id: 'posse', label: posseOwned ? 'Posse Pass ✓' : 'Posse Pass' },
    { id: 'allegiance', label: 'Allegiance' },
    { id: 'archive', label: 'Intel Archive' },
    { id: 'medals', label: 'Combat Medals', count: unlocked },
  ];

  const select = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, '', `#${next}`);
  };

  return (
    <div className={styles.screen}>
      <PageHeader
        eyebrow="Module 3 · Player Accounts & Progression"
        title="Your Passport"
        description="Where you stand in The Bleeding Banks Territories: rank, allegiance, reputation and the medals you have earned."
      />
      <ProfileHeader onOpenPosse={() => select('posse')} />
      <Tabs tabs={tabs} value={tab} onChange={select} label="Profile sections" idBase="profile" className={styles.tabs} />
      <div {...tabPanelProps('profile', tab)}>
        {tab === 'overview' ? <RankProgression /> : null}
        {tab === 'posse' ? <PossePass /> : null}
        {tab === 'allegiance' ? <Allegiance /> : null}
        {tab === 'archive' ? <IntelArchive /> : null}
        {tab === 'medals' ? (
          <div className={styles.medalsTab}>
            <p className={styles.lede}>
              Earned in High Noon Duels and on the Bounty Board. Unlocked medals show on your passport for every outlaw to see.
            </p>
            <MedalGrid />
          </div>
        ) : null}
      </div>
    </div>
  );
}
