"use client";

import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect, ReactNode } from 'react';

interface AuthGuardProps {
  children: ReactNode;
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const { token } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Wait until the token has been checked from localStorage
    if (token === null && localStorage.getItem('authToken') === null) {
      router.replace('/login');
    }
  }, [token, router]);

  if (token) {
    return <>{children}</>;
  }

  // You can return a loader here while the token is being checked
  return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
}

