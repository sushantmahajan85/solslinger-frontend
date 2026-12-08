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
  /** Room name shown in the header. */
  title: string;
  icon: React.ReactNode;
  /**
   * Milestone 2 funds Module 4 (Bank) first. A locked room shows Coming soon instead of its screen.
   */
  locked?: boolean;
  comingSoon?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: '/lobby', label: 'Frontier', title: 'Home · The Bloody Raven', icon: <HomeIcon size={18} /> },
  { href: '/bank', label: 'Bank', title: 'The Bank', icon: <CoinsIcon size={18} /> },
  {
    href: '/profile',
    label: 'Profile',
    title: 'Profile & Posse Pass',
    icon: <BadgeIcon size={18} />,
    locked: true,
    comingSoon: 'Posse Pass, rank paths and Syndicate Pardon open with Module 3.',
  },
  {
    href: '/lounge',
    label: 'Lounge',
    title: 'Live Lounge',
    icon: <ChatIcon size={18} />,
    locked: true,
    comingSoon: 'Live lounge, drinks and the profile canvas open with Module 1.',
  },
  {
    href: '/duels',
    label: 'Duels',
    title: 'High Noon Duels',
    icon: <RevolverIcon size={18} />,
    locked: true,
    comingSoon: 'High Noon duels and medals open with Module 2.',
  },
  {
    href: '/bounties',
    label: 'Bounties',
    title: 'Bounty Board',
    icon: <PosterIcon size={18} />,
    locked: true,
    comingSoon: 'Daily bounties and Instant Revenge open with Module 2.',
  },
  {
    href: '/territories',
    label: 'Territories',
    title: 'Territory Conquest',
    icon: <MapIcon size={18} />,
    locked: true,
    comingSoon: 'The seven-territory map opens with Module 5.',
  },
  {
    href: '/leaderboard',
    label: 'Leaderboard',
    title: 'Daily Leaderboard',
    icon: <TrophyIcon size={18} />,
    locked: true,
    comingSoon: 'Daily boards and the midnight sweep open with Module 5.',
  },
];

export function navItemForPath(pathname: string) {
  return NAV_ITEMS.find((item) => isActive(pathname, item.href));
}

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
