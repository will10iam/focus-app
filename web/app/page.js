'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // o próprio layout de (app) e as páginas de auth cuidam de redirecionar
    // mais adiante (pra /verificar-email ou /onboarding, se for o caso) —
    // aqui só decide entre "tem sessão" ou "não tem sessão"
    router.replace(user ? '/inicio' : '/login');
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" />
    </div>
  );
}
