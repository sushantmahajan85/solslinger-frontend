import type { Metadata } from 'next';
import { BankScreen } from '@/components/bank/BankScreen';

export const metadata: Metadata = { title: 'The Bank' };

export default function BankPage() {
  return <BankScreen />;
}
