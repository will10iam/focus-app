'use client';

import { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { parseQuickText } from '@/lib/parser';
import { computeRemindAt } from '@/lib/reminders';
import { ensureDefaultGroup } from '@/lib/ensureDefaultGroup';

export default function QuickAddInput({ groups, defaultReminder = 'on_time' }) {
  const { user } = useAuth();
  const [value, setValue] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const text = value.trim();
    if (!text) return;
    setValue(''); // limpa na hora — otimista, não espera a escrita confirmar

    const userGroups = groups.map((g) => ({ id: g.id, name: g.name }));
    const parsed = parseQuickText(text, { now: new Date(), userGroups });

    let groupId = parsed.groupId || groups.find((g) => g.name === 'Geral')?.id || groups[0]?.id;
    if (!groupId) {
      groupId = await ensureDefaultGroup(user.uid);
    }

    const remindAt = computeRemindAt(parsed.dueAt, defaultReminder);

    // fire-and-forget, conforme o padrão documentado em docs/pwa-offline.md
    // — sem await aqui pra não travar a UI se estiver offline
    addDoc(collection(db, 'users', user.uid, 'tasks'), {
      title: parsed.title,
      description: '',
      groupId,
      priority: parsed.priority || 'media',
      status: 'pendente',
      dueAt: parsed.dueAt || null,
      reminder: defaultReminder,
      remindAt: remindAt || null,
      remindedAt: null,
      subtasks: [],
      recurrence: parsed.recurrence,
      source: 'app_quick_add',
      originMessage: text,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      completedAt: null,
    }).catch((err) => {
      console.error('Erro ao criar tarefa:', err);
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 flex items-center gap-2.5 rounded-[10px] border-[1.5px] border-dashed border-border px-4 py-3"
    >
      <span className="flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-[5px] bg-surface-muted text-xs text-ink-soft">
        +
      </span>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Adicionar tarefa..."
        className="flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-faint"
      />
    </form>
  );
}
