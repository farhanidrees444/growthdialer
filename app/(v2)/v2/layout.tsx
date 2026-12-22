import type { ReactNode } from 'react';
import { V2Shell } from '@/components/v2/shell';
import './v2.css';

export const metadata = { title: { absolute: 'Home | GrowthDialer', template: '%s | GrowthDialer' } };

export default function V2Layout({ children }: { children: ReactNode }) {
  return <V2Shell>{children}</V2Shell>;
}
