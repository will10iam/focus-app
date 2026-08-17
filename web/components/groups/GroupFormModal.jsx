'use client';

import { useState } from 'react';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';

const ICON_OPTIONS = ['💼', '🏠', '📚', '🎯', '💰', '🩺', '🎨', '🏋️', '✈️', '🍽️', '🌱', '🎮'];
const COLOR_OPTIONS = ['#0A0A0A', '#FF0000', '#FF6464', '#3F7A56', '#3D6FA6', '#8B5CF6'];

export default function GroupFormModal({ mode, initialGroup, onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState(initialGroup?.name || '');
  const [icon, setIcon] = useState(initialGroup?.icon || ICON_OPTIONS[0]);
  const [color, setColor] = useState(initialGroup?.color || COLOR_OPTIONS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Dá um nome pro grupo.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      if (mode === 'edit') {
        await updateDoc(doc(db, 'users', user.uid, 'groups', initialGroup.id), {
          name: name.trim(),
          icon,
          color,
        });
      } else {
        await addDoc(collection(db, 'users', user.uid, 'groups'), {
          name: name.trim(),
          icon,
          color,
          createdAt: serverTimestamp(),
        });
      }
      onClose();
    } catch {
      setError('Não foi possível salvar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 px-5 py-10"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] rounded-2xl border border-border bg-surface p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">{mode === 'edit' ? 'Editar área' : 'Nova área'}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-xs text-ink-soft"
          >
            ✕
          </button>
        </div>

        {error && (
          <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-xs font-semibold text-red">{error}</p>
        )}

        <form onSubmit={handleSubmit}>
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
            Nome
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Estudos, Saúde, Finanças..."
            className="mb-4 w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
          />

          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
            Ícone
          </label>
          <div className="mb-4 grid grid-cols-6 gap-1.5">
            {ICON_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setIcon(opt)}
                className={`flex aspect-square items-center justify-center rounded-lg border-[1.5px] text-base ${
                  icon === opt ? 'border-ink bg-surface-muted' : 'border-border bg-bg'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
            Cor
          </label>
          <div className="mb-5 flex flex-wrap gap-2">
            {COLOR_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setColor(opt)}
                aria-label={`Cor ${opt}`}
                className="h-7 w-7 rounded-lg"
                style={{
                  background: opt,
                  outline: color === opt ? '2px solid var(--color-ink)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>

          <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-border bg-bg p-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg text-lg"
              style={{ background: `${color}22` }}
            >
              {icon}
            </div>
            <div>
              <div className="text-sm font-bold">{name || 'Nome do grupo'}</div>
              <div className="text-[11px] text-ink-faint">assim vai aparecer nas tarefas</div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg disabled:opacity-60"
            >
              {saving ? 'Salvando...' : mode === 'edit' ? 'Salvar' : 'Criar grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
