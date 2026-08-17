'use client';

import { useMemo, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useGroups } from '@/hooks/useGroups';
import { useTasks } from '@/hooks/useTasks';
import TaskList from '@/components/tasks/TaskList';
import QuickAddInput from '@/components/tasks/QuickAddInput';
import FilterChips from '@/components/tasks/FilterChips';
import { useTaskModal } from '@/contexts/TaskModalContext';

export default function HojePage() {
  const { user } = useAuth();
  const { groups } = useGroups();
  const { openEditTask } = useTaskModal();
  const [activeGroupId, setActiveGroupId] = useState(null);

  const { dueFrom, dueTo } = useMemo(() => {
    const now = new Date();
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    const to = new Date(now);
    to.setHours(23, 59, 59, 999);
    return { dueFrom: from, dueTo: to };
  }, []);

  const { tasks, loading } = useTasks({ groupId: activeGroupId || undefined, dueFrom, dueTo });
  const groupsById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);

  function handleToggleComplete(task) {
    const nextStatus = task.status === 'concluida' ? 'pendente' : 'concluida';
    updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
      status: nextStatus,
      completedAt: nextStatus === 'concluida' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.error('Erro ao atualizar tarefa:', err));
  }

  const todayLabel = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });

  return (
    <div>
      <h1 className="text-2xl font-bold">Hoje</h1>
      <p className="mb-5 mt-1 text-sm capitalize text-ink-soft">{todayLabel}</p>

      <FilterChips groups={groups} activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} />
      <QuickAddInput groups={groups} />
      <TaskList
        tasks={tasks}
        groupsById={groupsById}
        loading={loading}
        onToggleComplete={handleToggleComplete}
        onEdit={openEditTask}
        dateFormat="time"
        emptyMessage="Nada agendado pra hoje."
      />
    </div>
  );
}
