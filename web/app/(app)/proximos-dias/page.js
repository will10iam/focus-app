'use client';

import { useMemo, useState } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useGroups } from '@/hooks/useGroups';
import { useTasks } from '@/hooks/useTasks';
import TaskList from '@/components/tasks/TaskList';
import FilterChips from '@/components/tasks/FilterChips';
import { useTaskModal } from '@/contexts/TaskModalContext';

export default function ProximosDiasPage() {
  const { user } = useAuth();
  const { groups } = useGroups();
  const { openEditTask } = useTaskModal();
  const [activeGroupId, setActiveGroupId] = useState(null);
  const [rangeDays, setRangeDays] = useState(7);

  const { dueFrom, dueTo } = useMemo(() => {
    const now = new Date();
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + rangeDays - 1);
    to.setHours(23, 59, 59, 999);
    return { dueFrom: from, dueTo: to };
  }, [rangeDays]);

  const { tasks, loading } = useTasks({ groupId: activeGroupId || undefined, dueFrom, dueTo });
  const groupsById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);
  const dayGroups = useMemo(
    () => groupTasksByDay(tasks, dueFrom, rangeDays),
    [tasks, dueFrom, rangeDays]
  );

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
      <div className="mb-5 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Próximos dias</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {loading ? 'Carregando...' : `${tasks.length} tarefa(s)`}
          </p>
        </div>
        <div className="flex overflow-hidden rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setRangeDays(3)}
            className={`px-3.5 py-1.5 text-xs font-bold ${
              rangeDays === 3 ? 'bg-ink text-bg' : 'text-ink-soft'
            }`}
          >
            3d
          </button>
          <button
            type="button"
            onClick={() => setRangeDays(7)}
            className={`px-3.5 py-1.5 text-xs font-bold ${
              rangeDays === 7 ? 'bg-ink text-bg' : 'text-ink-soft'
            }`}
          >
            7d
          </button>
        </div>
      </div>

      <FilterChips groups={groups} activeGroupId={activeGroupId} onSelectGroup={setActiveGroupId} />

      {!loading &&
        dayGroups.map(({ date, label, tasks: dayTasks }) => (
          <div key={date.toISOString()} className="mb-6">
            <div className="mb-2.5 flex items-baseline gap-2">
              <span className="text-sm font-bold">{label}</span>
              <span className="text-xs text-ink-faint">
                {date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
              </span>
            </div>
            {dayTasks.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-border px-4 py-3 text-center text-xs text-ink-faint">
                Nada agendado
              </div>
            ) : (
              <TaskList
                tasks={dayTasks}
                groupsById={groupsById}
                loading={false}
                onToggleComplete={handleToggleComplete}
                onEdit={openEditTask}
                dateFormat="time"
              />
            )}
          </div>
        ))}
    </div>
  );
}

function groupTasksByDay(tasks, startDate, days) {
  const result = [];
  for (let i = 0; i < days; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);
    let label;
    if (i === 0) label = 'Hoje';
    else if (i === 1) label = 'Amanhã';
    else label = capitalize(date.toLocaleDateString('pt-BR', { weekday: 'long' }));

    const dayTasks = tasks.filter((t) => t.dueAt && isSameDay(t.dueAt.toDate(), date));
    result.push({ date, label, tasks: dayTasks });
  }
  return result;
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
