'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './useAuth';

/**
 * Usado só em /login, /cadastro e /recuperar-senha — telas que não fazem
 * sentido pra quem já está logado. Importante especialmente depois da
 * volta do signInWithRedirect do Google: como o redirect recarrega a
 * página do zero (diferente do popup antigo), é este hook que efetivamente
 * "termina" o fluxo de login, mandando o usuário pra /inicio.
 */
export function useRedirectIfAuthenticated() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace('/inicio');
    }
  }, [user, loading, router]);
}
