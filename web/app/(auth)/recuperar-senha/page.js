'use client';

import { useState } from 'react';
import Link from 'next/link';
import AuthCard from '@/components/auth/AuthCard';
import { useAuth } from '@/hooks/useAuth';
import { useRedirectIfAuthenticated } from '@/hooks/useRedirectIfAuthenticated';
import { mapAuthError } from '@/lib/authErrors';

export default function RecuperarSenhaPage() {
  useRedirectIfAuthenticated();
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      // por segurança, não revelamos se o e-mail existe ou não — mesmo
      // assim mostramos a tela de "enviado" pra não vazar essa informação
      if (err.code === 'auth/invalid-email') {
        setError(mapAuthError(err.code));
      } else {
        setSent(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <AuthCard>
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl text-green">
            ✓
          </div>
          <h2 className="mb-1 text-lg font-bold">E-mail enviado</h2>
          <p className="mb-5 text-xs text-ink-soft">
            Verifique <b className="text-ink">{email}</b> e siga o link pra criar uma nova senha.
          </p>
          <Link
            href="/login"
            className="block w-full rounded-lg bg-ink py-3 text-sm font-bold text-bg"
          >
            Voltar ao login
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <h2 className="mb-1 text-lg font-bold">Recuperar senha</h2>
      <p className="mb-5 text-xs text-ink-soft">
        Enviamos um link de redefinição pro seu e-mail cadastrado.
      </p>

      {error && (
        <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-xs font-semibold text-red">{error}</p>
      )}

      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
            E-mail
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-ink py-3 text-sm font-bold text-bg disabled:opacity-60"
        >
          {submitting ? 'Enviando...' : 'Enviar link de recuperação'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-soft">
        Lembrou a senha?{' '}
        <Link href="/login" className="font-bold text-ink">
          Entrar
        </Link>
      </p>
    </AuthCard>
  );
}
