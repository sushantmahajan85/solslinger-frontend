import { FrontierLayout } from '@/components/frontier/FrontierLayout';

/** Locked modules swap in Coming soon; do not require an instant shell. */
export const instant = false;

/** Frontier modules share one shell. Locked modules (1, 2, 3, 5) render Coming soon. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <FrontierLayout>{children}</FrontierLayout>;
}
