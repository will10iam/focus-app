'use client';

import { PriorityBadge, GroupBadge, RecurrenceBadge } from './Badges';

export default function TaskItem({ task, group, onToggleComplete, onEdit, dateFormat = 'full' }) {
  const isDone = task.status === 'concluida';
  const dueDate = task.dueAt ? task.dueAt.toDate() : null;
  const overdue = !isDone && dueDate && dueDate < new Date();

  return (
    <div className="flex items-start gap-3 rounded-[10px] border border-border bg-surface px-4 py-3.5">
      <button
        type="button"
        onClick={() => onToggleComplete(task)}
        aria-label={isDone ? 'Reabrir tarefa' : 'Concluir tarefa'}
        className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[6px] border-[1.5px] text-xs ${
          isDone ? 'border-ink bg-ink text-bg' : 'border-border text-transparent'
        }`}
      >
        ✓
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2.5">
          <span
            role={onEdit ? 'button' : undefined}
            onClick={onEdit ? () => onEdit(task) : undefined}
            className={`text-sm font-semibold ${isDone ? 'text-ink-faint line-through' : ''} ${
              onEdit ? 'cursor-pointer' : ''
            }`}
          >
            {task.title}
          </span>

          {task._hasPendingWrites ? (
            <span className="flex-shrink-0 whitespace-nowrap rounded-full bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-ink-faint">
              ↻ sincronizando
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onToggleComplete(task)}
              className="flex-shrink-0 whitespace-nowrap text-xs font-semibold text-ink"
            >
              {isDone ? 'Reabrir' : 'Concluir'}
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
          <PriorityBadge priority={task.priority} />
          <GroupBadge group={group} />
          <RecurrenceBadge type={task.recurrence?.type} />

          {dueDate && (
            <>
              <span className="text-ink-faint">·</span>
              <span className={`font-mono ${overdue ? 'font-semibold text-red' : ''}`}>
                {overdue ? 'venceu ' : ''}
                {formatDueDate(dueDate, dateFormat)}
              </span>
            </>
          )}

          {task.subtasks?.length > 0 && (
            <>
              <span className="text-ink-faint">·</span>
              <span>
                ☑ {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length} subtarefas
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Nota: não guardamos no banco se a hora foi definida explicitamente ou
// não, então usamos meia-noite (00:00) como sinal de "sem hora específica"
// pra decidir se mostra a hora junto da data. É uma simplificação — uma
// tarefa com vencimento literalmente à meia-noite mostraria só a data.
function formatDueDate(date, format) {
  if (format === 'time') {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  const datePart = date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const hasExplicitTime = date.getHours() !== 0 || date.getMinutes() !== 0;
  if (!hasExplicitTime) return datePart;
  const timePart = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} · ${timePart}`;
}
