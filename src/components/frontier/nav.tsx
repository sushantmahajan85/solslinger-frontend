import {
  BadgeIcon,
  ChatIcon,
  CoinsIcon,
  HomeIcon,
  MapIcon,
  PosterIcon,
  RevolverIcon,
  TrophyIcon,
} from '@/components/ui/Icons';

export interface NavItem {
  href: string;
  label: string;
  /** Longer name used in the menu drawer. */
  title: string;
  icon: React.ReactNode;
  /** Sidebar section heading. */
  group: string;
  /** Shown in the mobile bottom bar (the rest sit behind "More"). */
  primary?: boolean;
  /**
   * Milestone 2 funds Module 4 (Bank) first. Locked items stay in the nav with a
   * lock + Coming soon badge, but they must not navigate.
   */
  locked?: boolean;
  comingSoon?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/lobby', label: 'Frontier', title: 'Home · The Bloody Raven', icon: <HomeIcon size={18} />, group: 'The Saloon', primary: true },
  { href: '/bank', label: 'Bank', title: 'Credits & Wallet', icon: <CoinsIcon size={18} />, group: 'The Saloon', primary: true },
  {
    href: '/profile',
    label: 'Profile',
    title: 'Profile & Posse Pass',
    icon: <BadgeIcon size={18} />,
    group: 'Your Outlaw',
    primary: true,
    locked: true,
    comingSoon: 'Posse Pass, rank paths and Syndicate Pardon open with Module 3.',
  },
  {
    href: '/lounge',
    label: 'Lounge',
    title: 'Live Lounge',
    icon: <ChatIcon size={18} />,
    group: 'Social',
    primary: true,
    locked: true,
    comingSoon: 'Live lounge, drinks and the profile canvas open with Module 1.',
  },
  {
    href: '/duels',
    label: 'Duels',
    title: 'High Noon Duels',
    icon: <RevolverIcon size={18} />,
    group: 'Combat',
    locked: true,
    comingSoon: 'High Noon duels and medals open with Module 2.',
  },
  {
    href: '/bounties',
    label: 'Bounties',
    title: 'Bounty Board',
    icon: <PosterIcon size={18} />,
    group: 'Combat',
    locked: true,
    comingSoon: 'Daily bounties and Instant Revenge open with Module 2.',
  },
  {
    href: '/territories',
    label: 'Territories',
    title: 'Territory Conquest',
    icon: <MapIcon size={18} />,
    group: 'Conquest',
    locked: true,
    comingSoon: 'The seven-territory map opens with Module 5.',
  },
  {
    href: '/leaderboard',
    label: 'Leaderboard',
    title: 'Daily Leaderboard',
    icon: <TrophyIcon size={18} />,
    group: 'Conquest',
    locked: true,
    comingSoon: 'Daily boards and the midnight sweep open with Module 5.',
  },
];

export function comingSoonNotice(item: Pick<NavItem, 'title' | 'comingSoon'>) {
  return {
    tone: 'coming-soon' as const,
    eyebrow: 'Coming soon',
    title: item.title,
    message: item.comingSoon ?? 'This room is still being wired.',
    duration: 5200,
  };
}

export function navItemForPath(pathname: string) {
  return NAV_ITEMS.find((item) => isActive(pathname, item.href));
}

/** Items in sidebar order, bundled under their section headings. */
export const NAV_GROUPS = NAV_ITEMS.reduce<{ group: string; items: NavItem[] }[]>((groups, item) => {
  const last = groups[groups.length - 1];
  if (last?.group === item.group) last.items.push(item);
  else groups.push({ group: item.group, items: [item] });
  return groups;
}, []);

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
