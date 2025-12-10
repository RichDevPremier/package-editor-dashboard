import AuthGuard from '@/components/auth-guard';
import { ReactNode } from 'react';

export default function ProductsLayout({ children }: { children: ReactNode }) {
  return <AuthGuard>{children}</AuthGuard>;
}

