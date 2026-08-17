'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthCard from '@/components/auth/AuthCard';
import RequireAuth from '@/components/auth/RequireAuth';
import { useAuth } from '@/hooks/useAuth';

const COOLDOWN_SECONDS = 30;

function VerificarEmailContent() {
  const router = useRouter();
  const { user, logout, resendVerification, refreshUser } = useAuth();
  const [cooldown, setCooldown] = useState(0);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const timerRef = useRef(null);

  useEffect(() => {
    return () => clearInterval(timerRef.current);
  }, []);

  function startCooldown() {
    setCooldown(COOLDOWN_SECONDS);
    timerRef.current = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function handleResend() {
    setNotice('');
    try {
      await resendVerification();
      setNotice('E-mail reenviado.');
      startCooldown();
    } catch {
      setNotice('Não deu pra reenviar agora. Tente de novo em instantes.');
    }
  }

  async function handleCheck() {
    setNotice('');
    setChecking(true);
    try {
      const refreshed = await refreshUser();
      if (refreshed?.emailVerified) {
        router.push('/onboarding');
      } else {
        setNotice('Ainda não confirmado. Verifique sua caixa de entrada (e o spam).');
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <AuthCard>
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-coral-100 text-2xl text-coral">
          ✉️
        </div>
        <h2 className="mb-2 text-lg font-bold">Confirme seu e-mail</h2>
        <p className="text-xs text-ink-soft">Enviamos um link de confirmação pra</p>
        <p className="mb-3 text-xs font-bold text-ink">{user?.email}</p>
        <p className="mb-5 text-xs text-ink-soft">Você precisa confirmar antes de usar o Foco.</p>

        {notice && <p className="mb-3 text-xs font-semibold text-ink-soft">{notice}</p>}

        <button
          type="button"
          onClick={handleCheck}
          disabled={checking}
          className="mb-2.5 w-full rounded-lg bg-ink py-3 text-sm font-bold text-bg disabled:opacity-60"
        >
          {checking ? 'Verificando...' : 'Já confirmei, continuar'}
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0}
          className="w-full rounded-lg border border-border bg-surface py-3 text-sm font-bold text-ink disabled:opacity-50"
        >
          {cooldown > 0 ? `Reenviar e-mail (${cooldown}s)` : 'Reenviar e-mail'}
        </button>

        <button
          type="button"
          onClick={logout}
          className="mt-5 text-xs font-semibold text-ink-soft"
        >
          Sair e usar outra conta
        </button>
      </div>
    </AuthCard>
  );
}

export default function VerificarEmailPage() {
  return (
    <RequireAuth>
      <VerificarEmailContent />
    </RequireAuth>
  );
}
