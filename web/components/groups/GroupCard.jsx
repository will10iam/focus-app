'use client';

import { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import firebaseApp from '@/lib/firebase';

export default function GroupCard({ group, onEdit }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  async function handleDelete() {
    setError('');
    setDeleting(true);
    try {
      const functions = getFunctions(firebaseApp);
      const deleteGroupFn = httpsCallable(functions, 'deleteGroup');
      await deleteGroupFn({ groupId: group.id });
      setMenuOpen(false);
    } catch (err) {
      // a Cloud Function devolve 'failed-precondition' quando existem
      // tarefas vinculadas — a mensagem já vem pronta pra mostrar
      setError(err.message || 'Não foi possível excluir.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-lg text-lg"
            style={{ background: `${group.color}22` }}
          >
            {group.icon}
          </div>
          <div>
            <div className="text-[15px] font-bold">{group.name}</div>
            <div className="text-xs text-ink-soft">
              {group.pending} pendente{group.pending !== 1 ? 's' : ''}
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-ink-soft"
          >
            ⋮
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-8 z-10 w-36 rounded-lg border border-border bg-surface p-1 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  onEdit();
                  setMenuOpen(false);
                }}
                className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold hover:bg-surface-muted"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-semibold text-red hover:bg-red-100 disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span>
          {group.done}/{group.total} concluídas
        </span>
        <span className="font-mono font-bold">{group.total > 0 ? `${group.pct}%` : '—'}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full rounded-full bg-ink" style={{ width: `${group.pct}%` }} />
      </div>

      {error && <p className="mt-2.5 text-xs font-semibold text-red">{error}</p>}
    </div>
  );
}
