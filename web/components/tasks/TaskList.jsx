'use client';

import TaskItem from './TaskItem';

export default function TaskList({
  tasks,
  groupsById,
  loading,
  onToggleComplete,
  onEdit,
  dateFormat = 'full',
  emptyMessage = 'Nada por aqui.',
}) {
  if (loading) {
    return <div className="py-8 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  if (tasks.length === 0) {
    return (
      <div className="rounded-[10px] border border-dashed border-border px-4 py-9 text-center text-xs text-ink-faint">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          group={groupsById[task.groupId]}
          onToggleComplete={onToggleComplete}
          onEdit={onEdit}
          dateFormat={dateFormat}
        />
      ))}
    </div>
  );
}
