'use client';

import { useMemo, useState } from 'react';
import { useGroups } from '@/hooks/useGroups';
import { useTasks } from '@/hooks/useTasks';
import GroupCard from '@/components/groups/GroupCard';
import GroupFormModal from '@/components/groups/GroupFormModal';

export default function GruposPage() {
  const { groups, loading } = useGroups();
  const { tasks } = useTasks({});
  const [modalState, setModalState] = useState(null); // null | {mode:'create'} | {mode:'edit', group}

  const groupsWithStats = useMemo(() => {
    return groups.map((g) => {
      const groupTasks = tasks.filter((t) => t.groupId === g.id);
      const pending = groupTasks.filter((t) => t.status === 'pendente' || t.status === 'andamento').length;
      const done = groupTasks.filter((t) => t.status === 'concluida').length;
      const total = groupTasks.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return { ...g, total, done, pending, pct };
    });
  }, [groups, tasks]);

  return (
    <div>
      <div className="mb-5 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Grupos</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Toda tarefa pertence a um grupo. Organize suas áreas aqui.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalState({ mode: 'create' })}
          className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg"
        >
          + Nova área
        </button>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-ink-faint">Carregando...</div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5">
          {groupsWithStats.map((g) => (
            <GroupCard key={g.id} group={g} onEdit={() => setModalState({ mode: 'edit', group: g })} />
          ))}

          <button
            type="button"
            onClick={() => setModalState({ mode: 'create' })}
            className="flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-border text-sm font-semibold text-ink-faint"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-lg text-ink-soft">
              +
            </span>
            Nova área
          </button>
        </div>
      )}

      {modalState && (
        <GroupFormModal
          mode={modalState.mode}
          initialGroup={modalState.group}
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  );
}
