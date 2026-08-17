'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

/**
 * Envolve páginas que exigem login. Ver a decisão de arquitetura em
 * docs/estrutura-projeto.md: proteção via componente client-side (não
 * middleware), aceitando um flash breve de loading em troca de bem menos
 * complexidade.
 */
export default function RequireAuth({ children, requireVerified = false }) {
  const { user, loading, emailVerified } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (requireVerified && !emailVerified) {
      router.replace('/verificar-email');
    }
  }, [loading, user, emailVerified, requireVerified, router]);

  const blocked = loading || !user || (requireVerified && !emailVerified);

  if (blocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" />
      </div>
    );
  }

  return children;
}
