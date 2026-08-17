'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useGroups } from '@/hooks/useGroups';
import { useTasks } from '@/hooks/useTasks';
import TaskList from '@/components/tasks/TaskList';
import QuickAddInput from '@/components/tasks/QuickAddInput';
import { useTaskModal } from '@/contexts/TaskModalContext';

const TOTAL_STEPS = 4;

export default function RevisaoSemanalPage() {
  const { user } = useAuth();
  const { groups } = useGroups();
  const { openEditTask } = useTaskModal();
  const { tasks, loading } = useTasks({});
  const router = useRouter();
  const [step, setStep] = useState(1);

  const groupsById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);

  const { weekStart, nextWeekEnd, now } = useMemo(() => {
    const n = new Date();
    const start = new Date(n);
    start.setDate(start.getDate() - 7);
    const end = new Date(n);
    end.setDate(end.getDate() + 7);
    end.setHours(23, 59, 59, 999);
    return { weekStart: start, nextWeekEnd: end, now: n };
  }, []);

  const data = useMemo(() => {
    if (loading) return null;

    const completedThisWeek = tasks.filter(
      (t) => t.status === 'concluida' && t.completedAt && inRange(t.completedAt.toDate(), weekStart, now)
    );
    const createdThisWeek = tasks.filter(
      (t) => t.createdAt && inRange(t.createdAt.toDate(), weekStart, now)
    );
    const waiting = tasks.filter(
      (t) => t.dueAt && t.dueAt.toDate() < now && t.status !== 'concluida' && t.status !== 'cancelada'
    );
    // aqui dá pra ser preciso de verdade (diferente da simplificação no
    // Início): checamos se cada conclusão aconteceu antes/no prazo do
    // próprio vencimento da tarefa
    const onTime = completedThisWeek.filter((t) => !t.dueAt || t.completedAt.toDate() <= t.dueAt.toDate());
    const onTimePct = completedThisWeek.length > 0 ? Math.round((onTime.length / completedThisWeek.length) * 100) : 0;

    const upcoming = tasks
      .filter(
        (t) =>
          t.dueAt &&
          t.dueAt.toDate() > now &&
          t.dueAt.toDate() <= nextWeekEnd &&
          t.status !== 'concluida' &&
          t.status !== 'cancelada'
      )
      .sort((a, b) => a.dueAt.toDate() - b.dueAt.toDate());

    return { completedThisWeek, createdThisWeek, waiting, onTimePct, upcoming };
  }, [tasks, loading, weekStart, nextWeekEnd, now]);

  function handleToggleComplete(task) {
    const nextStatus = task.status === 'concluida' ? 'pendente' : 'concluida';
    updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
      status: nextStatus,
      completedAt: nextStatus === 'concluida' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.error('Erro ao atualizar tarefa:', err));
  }

  function next() {
    if (step < TOTAL_STEPS) setStep(step + 1);
    else router.push('/inicio');
  }
  function prev() {
    if (step > 1) setStep(step - 1);
  }

  if (loading || !data) {
    return <div className="py-10 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="text-2xl font-bold">Revisão semanal</h1>
      <p className="mb-5 mt-1 text-sm text-ink-soft">Feche a semana e planeje a próxima.</p>

      <div className="mb-5 grid grid-cols-4 gap-3">
        <MetricCard label="Concluídas" value={data.completedThisWeek.length} tone="good" />
        <MetricCard label="Criadas" value={data.createdThisWeek.length} />
        <MetricCard
          label="Esperando"
          value={data.waiting.length}
          tone={data.waiting.length > 0 ? 'warn' : undefined}
        />
        <MetricCard label="No prazo" value={`${data.onTimePct}%`} tone="good" />
      </div>

      <div className="mb-5 flex gap-1.5">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-ink' : 'bg-surface-muted'}`} />
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-surface p-6">
        {step === 1 && (
          <StepShell
            tag="Passo 1 de 4"
            title="Semana passada"
            desc="Revise o que você concluiu e reconheça o progresso."
          >
            {data.completedThisWeek.length === 0 ? (
              <EmptyState
                icon="✓"
                msg="Nenhuma tarefa concluída esta semana"
                sub="A semana começa do zero — você pode fazer diferente agora!"
              />
            ) : (
              <TaskList
                tasks={data.completedThisWeek}
                groupsById={groupsById}
                loading={false}
                onToggleComplete={handleToggleComplete}
                onEdit={openEditTask}
                dateFormat="full"
              />
            )}
          </StepShell>
        )}

        {step === 2 && (
          <StepShell
            tag="Passo 2 de 4"
            title="Criadas na semana"
            desc="Tudo que entrou no seu radar nos últimos 7 dias."
          >
            {data.createdThisWeek.length === 0 ? (
              <EmptyState icon="＋" msg="Nada criado essa semana" />
            ) : (
              <div className="flex flex-col gap-2">
                {data.createdThisWeek.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2.5 rounded-[10px] border border-border bg-bg px-3.5 py-2.5 text-sm"
                  >
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-ink-faint" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.title}</span>
                    <span className="flex-shrink-0 text-xs text-ink-faint">
                      {t.source === 'telegram' ? 'via Telegram' : 'app'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </StepShell>
        )}

        {step === 3 && (
          <StepShell
            tag="Passo 3 de 4"
            title="Ficaram esperando"
            desc="Tarefas que passaram do prazo. Decida: reagendar, ou deixar pra trás."
          >
            {data.waiting.length === 0 ? (
              <EmptyState icon="✓" msg="Nada atrasado — tudo em dia" />
            ) : (
              <TaskList
                tasks={data.waiting}
                groupsById={groupsById}
                loading={false}
                onToggleComplete={handleToggleComplete}
                onEdit={openEditTask}
                dateFormat="full"
              />
            )}
          </StepShell>
        )}

        {step === 4 && (
          <StepShell
            tag="Passo 4 de 4"
            title="Planejar próxima semana"
            desc="Adicione o que já sabe que vai precisar fazer."
          >
            <QuickAddInput groups={groups} />
            {data.upcoming.length > 0 && (
              <TaskList
                tasks={data.upcoming}
                groupsById={groupsById}
                loading={false}
                onToggleComplete={handleToggleComplete}
                onEdit={openEditTask}
                dateFormat="full"
              />
            )}
          </StepShell>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
          <button
            type="button"
            onClick={prev}
            disabled={step === 1}
            className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink disabled:opacity-35"
          >
            ← Anterior
          </button>
          <span className="font-mono text-xs text-ink-faint">
            {step} / {TOTAL_STEPS}
          </span>
          <button
            type="button"
            onClick={next}
            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg"
          >
            {step === TOTAL_STEPS ? 'Concluir revisão ✓' : 'Próximo →'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StepShell({ tag, title, desc, children }) {
  return (
    <div>
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-ink-faint">{tag}</div>
      <h2 className="mb-1.5 text-lg font-bold">{title}</h2>
      <p className="mb-5 text-sm text-ink-soft">{desc}</p>
      {children}
    </div>
  );
}

function EmptyState({ icon, msg, sub }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-9 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted text-lg">
        {icon}
      </div>
      <div className="text-sm font-semibold">{msg}</div>
      {sub && <div className="max-w-[280px] text-xs text-ink-faint">{sub}</div>}
    </div>
  );
}

function MetricCard({ label, value, tone }) {
  const toneClass = tone === 'good' ? 'text-green' : tone === 'warn' ? 'text-red' : '';
  return (
    <div className="rounded-xl border border-border bg-surface p-3.5">
      <div className="mb-1.5 text-[11px] uppercase tracking-wide text-ink-soft">{label}</div>
      <div className={`font-mono text-xl font-semibold ${toneClass}`}>{value}</div>
    </div>
  );
}

function inRange(date, from, to) {
  return date >= from && date <= to;
}
