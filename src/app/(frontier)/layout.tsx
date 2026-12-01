import { FrontierLayout } from '@/components/frontier/FrontierLayout';

/** Modules 1, 2, 3 and 5 share one shell and one prototype state, kept alive between pages. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <FrontierLayout>{children}</FrontierLayout>;
}
