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

export default function TarefasPage() {
  const { user } = useAuth();
  const { groups } = useGroups();
  const { openEditTask } = useTaskModal();
  const [activeGroupId, setActiveGroupId] = useState(null);

  const { tasks, loading } = useTasks({ groupId: activeGroupId || undefined });
  const groupsById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);

  function handleToggleComplete(task) {
    const nextStatus = task.status === 'concluida' ? 'pendente' : 'concluida';
    updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
      status: nextStatus,
      completedAt: nextStatus === 'concluida' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.error('Erro ao atualizar tarefa:', err));
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Tarefas</h1>
      <p className="mb-5 mt-1 text-sm text-ink-soft">
        {loading ? 'Carregando...' : `${tasks.length} tarefa(s) no total`}
      </p>

      <FilterChips groups={groups} activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} />
      <QuickAddInput groups={groups} />
      <TaskList
        tasks={tasks}
        groupsById={groupsById}
        loading={loading}
        onToggleComplete={handleToggleComplete}
        onEdit={openEditTask}
        dateFormat="full"
        emptyMessage="Nenhuma tarefa ainda. Crie a primeira acima."
      />
    </div>
  );
}
