'use client';

import { useState } from 'react';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useGroups } from '@/hooks/useGroups';
import { useUserDoc } from '@/hooks/useUserDoc';
import { computeRemindAt, REMINDER_LABELS } from '@/lib/reminders';
import { ensureDefaultGroup } from '@/lib/ensureDefaultGroup';

const PRIORITY_OPTIONS = [
  { value: 'baixa', label: 'Baixa' },
  { value: 'media', label: 'Média' },
  { value: 'alta', label: 'Alta' },
  { value: 'urgente', label: 'Urg.' },
];
const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Não repete' },
  { value: 'daily', label: 'Diária' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensal' },
];
const REMINDER_OPTIONS = Object.entries(REMINDER_LABELS); // [ [key, label], ... ]

export default function TaskFormModal({ mode, initialTask, onClose }) {
  const { user } = useAuth();
  const { groups } = useGroups();
  const { data: userDoc } = useUserDoc();

  const isEdit = mode === 'edit';
  const defaultReminder = userDoc?.preferences?.defaultReminder || 'on_time';
  const defaultPriority = userDoc?.preferences?.defaultPriority || 'media';

  const [title, setTitle] = useState(initialTask?.title || '');
  const [description, setDescription] = useState(initialTask?.description || '');
  const [groupId, setGroupId] = useState(initialTask?.groupId || '');
  const [priority, setPriority] = useState(initialTask?.priority || defaultPriority);
  const [dueDate, setDueDate] = useState(toDateInputValue(initialTask?.dueAt));
  const [dueTime, setDueTime] = useState(toTimeInputValue(initialTask?.dueAt));
  const [reminder, setReminder] = useState(initialTask?.reminder || defaultReminder);
  const [recurrence, setRecurrence] = useState(initialTask?.recurrence?.type || 'none');
  const [subtasks, setSubtasks] = useState(initialTask?.subtasks || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function addSubtask() {
    setSubtasks((prev) => [...prev, { id: crypto.randomUUID(), title: '', done: false }]);
  }
  function updateSubtaskTitle(id, value) {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, title: value } : s)));
  }
  function toggleSubtaskDone(id) {
    setSubtasks((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  }
  function removeSubtask(id) {
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!title.trim()) {
      setError('Dá um título pra tarefa.');
      return;
    }
    setError('');
    setSaving(true);

    try {
      let finalGroupId = groupId;
      if (!finalGroupId) {
        finalGroupId = await ensureDefaultGroup(user.uid);
      }

      const dueAt = dueDate ? new Date(`${dueDate}T${dueTime || '00:00'}`) : null;
      const remindAt = computeRemindAt(dueAt, reminder);
      const cleanSubtasks = subtasks
        .map((s) => ({ ...s, title: s.title.trim() }))
        .filter((s) => s.title.length > 0);

      const payload = {
        title: title.trim(),
        description: description.trim(),
        groupId: finalGroupId,
        priority,
        dueAt,
        reminder,
        remindAt,
        subtasks: cleanSubtasks,
        recurrence: { type: recurrence },
        updatedAt: serverTimestamp(),
      };

      if (isEdit) {
        // se a data/lembrete mudou, o remindedAt precisa resetar — senão o
        // cron nunca mais dispara esse lembrete (achando que já foi enviado)
        payload.remindedAt = null;
        await updateDoc(doc(db, 'users', user.uid, 'tasks', initialTask.id), payload);
      } else {
        await addDoc(collection(db, 'users', user.uid, 'tasks'), {
          ...payload,
          status: 'pendente',
          remindedAt: null,
          source: 'app_form',
          originMessage: '',
          createdAt: serverTimestamp(),
          completedAt: null,
        });
      }
      onClose();
    } catch (err) {
      console.error('Erro ao salvar tarefa:', err);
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
        className="w-full max-w-[520px] rounded-2xl border border-border bg-surface p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-lg font-bold">{isEdit ? 'Editar tarefa' : 'Nova tarefa'}</h3>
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
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="O que precisa ser feito?"
            className="mb-3.5 w-full rounded-lg border border-border bg-bg px-3.5 py-3 text-base font-semibold text-ink"
          />

          <FieldLabel>Descrição (opcional)</FieldLabel>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalhes, links, contexto..."
            rows={2}
            className="mb-4 w-full resize-y rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
          />

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Grupo</FieldLabel>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
              >
                {groups.length === 0 && <option value="">Geral (será criado)</option>}
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.icon} {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Prioridade</FieldLabel>
              <div className="flex gap-1.5">
                {PRIORITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPriority(opt.value)}
                    className={`flex-1 rounded-lg border-[1.5px] px-1 py-2 text-xs font-bold ${
                      priority === opt.value
                        ? 'border-ink bg-surface-muted text-ink'
                        : 'border-border bg-bg text-ink-soft'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Data de vencimento</FieldLabel>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
              />
            </div>
            <div>
              <FieldLabel>Hora</FieldLabel>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                disabled={!dueDate}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink disabled:opacity-50"
              />
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Lembrete</FieldLabel>
              <select
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                disabled={!dueDate}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink disabled:opacity-50"
              >
                {REMINDER_OPTIONS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Repete</FieldLabel>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <FieldLabel>Subtarefas</FieldLabel>
          <div className="mb-2 flex flex-col gap-1.5">
            {subtasks.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSubtaskDone(s.id)}
                  className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-[5px] border-[1.5px] text-[9px] ${
                    s.done ? 'border-ink bg-ink text-bg' : 'border-border text-transparent'
                  }`}
                >
                  ✓
                </button>
                <input
                  value={s.title}
                  onChange={(e) => updateSubtaskTitle(s.id, e.target.value)}
                  placeholder="Nova subtarefa..."
                  className="flex-1 border-b border-border bg-transparent px-0.5 py-1 text-sm text-ink outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeSubtask(s.id)}
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md text-ink-faint"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={addSubtask}
            className="mb-5 px-0.5 py-1.5 text-xs font-semibold text-ink-soft"
          >
            + Adicionar subtarefa
          </button>

          <div className="flex justify-end gap-2 border-t border-border pt-5">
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
              {saving ? 'Salvando...' : isEdit ? 'Salvar alterações' : 'Criar tarefa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function FieldLabel({ children }) {
  return (
    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
      {children}
    </label>
  );
}

function toDateInputValue(timestamp) {
  if (!timestamp) return '';
  const d = timestamp.toDate();
  return d.toISOString().slice(0, 10);
}
function toTimeInputValue(timestamp) {
  if (!timestamp) return '';
  const d = timestamp.toDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
