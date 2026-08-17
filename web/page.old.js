'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AuthCard from '@/components/auth/AuthCard';
import { useAuth } from '@/hooks/useAuth';
import { useRedirectIfAuthenticated } from '@/hooks/useRedirectIfAuthenticated';
import { mapAuthError } from '@/lib/authErrors';

export default function LoginPage() {
  useRedirectIfAuthenticated();
  const router = useRouter();
  const { signIn, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signIn(email, password);
      router.push('/inicio');
    } catch (err) {
      setError(mapAuthError(err.code));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError('');
    try {
      // signInWithRedirect navega o navegador inteiro pro Google — o
      // código depois desse await não chega a rodar (a página descarrega).
      // O retorno é tratado em useAuth.js quando a página recarrega.
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthError(err.code));
    }
  }

  return (
    <AuthCard>
      <h2 className="mb-1 text-lg font-bold">Entrar</h2>
      <p className="mb-5 text-xs text-ink-soft">Bem-vindo de volta.</p>

      {error && (
        <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-xs font-semibold text-red">{error}</p>
      )}

      <form onSubmit={handleSubmit}>
        <Field label="E-mail">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
          />
        </Field>
        <Field label="Senha">
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
          />
        </Field>

        <div className="-mt-1.5 mb-4 flex justify-end">
          <Link href="/recuperar-senha" className="text-xs font-semibold text-ink-soft">
            Esqueci minha senha
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-ink py-3 text-sm font-bold text-bg disabled:opacity-60"
        >
          {submitting ? 'Entrando...' : 'Entrar'}
        </button>
      </form>

      <div className="my-4 flex items-center gap-2.5 text-[11px] text-ink-faint">
        <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        onClick={handleGoogle}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface py-3 text-sm font-bold text-ink"
      >
        <GoogleIcon /> Continuar com Google
      </button>

      <p className="mt-5 text-center text-sm text-ink-soft">
        Não tem conta?{' '}
        <Link href="/cadastro" className="font-bold text-ink">
          Criar conta
        </Link>
      </p>
    </AuthCard>
  );
}

function Field({ label, children }) {
  return (
    <div className="mb-3.5">
      <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
        {label}
      </label>
      {children}
    </div>
  );
}

function GoogleIcon() {
  return (
    <span
      className="h-4 w-4 rounded-full"
      style={{
        background:
          'conic-gradient(#4285F4 0 25%, #34A853 25% 50%, #FBBC05 50% 75%, #EA4335 75% 100%)',
      }}
    />
  );
}
