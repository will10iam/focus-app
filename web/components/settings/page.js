'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useGroups } from '@/hooks/useGroups';
import { useTasks } from '@/hooks/useTasks';
import { useUserDoc } from '@/hooks/useUserDoc';
import { useTaskModal } from '@/contexts/TaskModalContext';
import { PriorityBadge, GroupBadge } from '@/components/tasks/Badges';

const STATUS_COLORS = {
  pendente: 'var(--color-ink-faint)',
  andamento: '#3D6FA6',
  concluida: 'var(--color-green)',
  cancelada: 'var(--color-red)',
};
const STATUS_LABELS = {
  pendente: 'Pendente',
  andamento: 'Em andamento',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

export default function InicioPage() {
  const { groups } = useGroups();
  const { tasks, loading } = useTasks({});
  const { data: userDoc } = useUserDoc();
  const { openEditTask } = useTaskModal();

  const groupsById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);
  const emAndamento = useMemo(() => tasks.filter((t) => t.status === 'andamento'), [tasks]);

  const metrics = useMemo(() => {
    if (loading) return null;
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const total = tasks.length;
    const hoje = tasks.filter((t) => t.dueAt && inRange(t.dueAt.toDate(), todayStart, todayEnd)).length;
    const concluidasHoje = tasks.filter(
      (t) => t.status === 'concluida' && t.completedAt && inRange(t.completedAt.toDate(), todayStart, todayEnd)
    ).length;
    const esperando = tasks.filter(
      (t) => t.dueAt && t.dueAt.toDate() < now && t.status !== 'concluida' && t.status !== 'cancelada'
    );
    const concluidas = tasks.filter((t) => t.status === 'concluida').length;
    // simplificação: "no prazo" aqui é concluídas/total — não rastreamos se
    // cada tarefa foi concluída antes ou depois do próprio vencimento
    const noPrazoPct = total > 0 ? Math.round((concluidas / total) * 100) : 0;

    const statusCounts = {
      pendente: tasks.filter((t) => t.status === 'pendente').length,
      andamento: tasks.filter((t) => t.status === 'andamento').length,
      concluida: concluidas,
      cancelada: tasks.filter((t) => t.status === 'cancelada').length,
    };

    return { total, hoje, concluidasHoje, esperando, noPrazoPct, statusCounts };
  }, [tasks, loading]);

  const groupsProgress = useMemo(() => {
    return groups.map((g) => {
      const groupTasks = tasks.filter((t) => t.groupId === g.id);
      const done = groupTasks.filter((t) => t.status === 'concluida').length;
      const pct = groupTasks.length > 0 ? Math.round((done / groupTasks.length) * 100) : 0;
      return { ...g, total: groupTasks.length, done, pct };
    });
  }, [groups, tasks]);

  if (loading || !metrics) {
    return <div className="py-10 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Início</h1>
      <p className="mb-5 mt-1 text-sm text-ink-soft">
        Mapa do que precisa de atenção, do que pode esperar e do que está andando.
      </p>

      <div className="mb-5 grid grid-cols-5 gap-3">
        <MetricCard label="Total de tarefas" value={metrics.total} />
        <MetricCard label="Tarefas hoje" value={metrics.hoje} />
        <MetricCard label="Concluídas hoje" value={metrics.concluidasHoje} tone="good" />
        <MetricCard
          label="Esperando"
          value={metrics.esperando.length}
          tone={metrics.esperando.length > 0 ? 'warn' : undefined}
        />
        <MetricCard label="No prazo" value={`${metrics.noPrazoPct}%`} tone="good" />
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-4">
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-bold">Distribuição por status</h3>
            {Object.entries(metrics.statusCounts).map(([status, count]) => (
              <StatusRow
                key={status}
                label={STATUS_LABELS[status]}
                count={count}
                total={metrics.total}
                color={STATUS_COLORS[status]}
              />
            ))}
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-bold">Em andamento</h3>
            {emAndamento.length === 0 ? (
              <p className="text-xs text-ink-soft">Nenhuma tarefa em andamento.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {emAndamento.slice(0, 4).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openEditTask(t)}
                    className="rounded-[10px] border border-border bg-bg px-3.5 py-2.5 text-left"
                  >
                    <div className="mb-1.5 text-sm font-semibold">{t.title}</div>
                    <div className="flex flex-wrap gap-1.5">
                      <PriorityBadge priority={t.priority} />
                      <GroupBadge group={groupsById[t.groupId]} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-bold">Ficaram esperando</h3>
            {metrics.esperando.length === 0 ? (
              <p className="text-xs text-ink-soft">Nada esperando por aqui.</p>
            ) : (
              <div className="flex flex-col">
                {metrics.esperando.slice(0, 6).map((t, i) => (
                  <div
                    key={t.id}
                    className={`flex items-center gap-2.5 py-2.5 text-sm ${
                      i > 0 ? 'border-t border-border' : ''
                    }`}
                  >
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-red" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.title}</span>
                    <span className="flex-shrink-0 font-mono text-xs font-semibold text-red">
                      venceu {t.dueAt.toDate().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h3 className="mb-3 text-sm font-bold">Grupos</h3>
            {groupsProgress.length === 0 ? (
              <p className="text-xs text-ink-soft">Nenhum grupo ainda.</p>
            ) : (
              groupsProgress.map((g) => (
                <div key={g.id} className="mb-3.5 last:mb-0">
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md bg-surface-muted text-xs">
                        {g.icon}
                      </span>
                      {g.name}
                    </span>
                    <span className="font-mono text-xs text-ink-soft">
                      {g.total > 0 ? `${g.pct}%` : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${g.pct}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-bold">Telegram</h3>
              {userDoc?.telegram?.linked ? (
                <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green">
                  Conectado
                </span>
              ) : (
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-ink-faint">
                  Não conectado
                </span>
              )}
            </div>
            {userDoc?.telegram?.linked ? (
              <p className="text-xs text-ink-soft">
                Suas mensagens no bot viram tarefas automaticamente.
              </p>
            ) : (
              <p className="text-xs text-ink-soft">
                Conecte pra criar tarefas direto do chat.{' '}
                <Link href="/configuracoes" className="font-semibold text-ink">
                  Configurar →
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, tone }) {
  const toneClass = tone === 'good' ? 'text-green' : tone === 'warn' ? 'text-red' : '';
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-2 text-xs text-ink-soft">{label}</div>
      <div className={`font-mono text-2xl font-semibold ${toneClass}`}>{value}</div>
    </div>
  );
}

function StatusRow({ label, count, total, color }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="mb-2.5 flex items-center gap-2.5 text-[13px] last:mb-0">
      <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: color }} />
      <span className="w-28 flex-shrink-0 text-ink-soft">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="w-5 flex-shrink-0 text-right font-mono font-semibold">{count}</span>
    </div>
  );
}

function inRange(date, from, to) {
  return date >= from && date <= to;
}
