'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateProfile } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { Card, FieldLabel } from './shared';

export default function AccountTab() {
  const { user, logout, resetPassword } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  async function handleSaveName(event) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await updateProfile(auth.currentUser, { displayName: name.trim() });
      await updateDoc(doc(db, 'users', user.uid), { name: name.trim() });
      setMessage('Salvo!');
    } catch {
      setMessage('Não foi possível salvar agora.');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword() {
    setSendingReset(true);
    setMessage('');
    try {
      await resetPassword(user.email);
      setMessage('Link de redefinição enviado pro seu e-mail.');
    } catch {
      setMessage('Não foi possível enviar o link agora.');
    } finally {
      setSendingReset(false);
    }
  }

  async function handleLogout() {
    await logout();
    router.push('/login');
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title="Perfil" sub="Suas informações pessoais.">
        <form onSubmit={handleSaveName}>
          <div className="mb-3.5 grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Nome</FieldLabel>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
              />
            </div>
            <div>
              <FieldLabel>E-mail</FieldLabel>
              <input
                value={user?.email || ''}
                disabled
                className="w-full rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm text-ink-faint"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
          {message && <p className="mt-2.5 text-xs font-semibold text-ink-soft">{message}</p>}
        </form>
      </Card>

      <Card title="Senha" sub="Enviamos um link por e-mail pra você definir uma nova senha.">
        <button
          type="button"
          onClick={handleResetPassword}
          disabled={sendingReset}
          className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink disabled:opacity-60"
        >
          {sendingReset ? 'Enviando...' : 'Enviar link de redefinição'}
        </button>
      </Card>

      <Card title="Sessão" sub={`Conta: ${user?.email}`}>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-red-100 bg-surface px-4 py-2.5 text-sm font-bold text-red"
        >
          ↪ Sair da conta
        </button>
      </Card>
    </div>
  );
}
