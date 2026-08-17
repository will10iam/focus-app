'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import RequireAuth from '@/components/auth/RequireAuth';
import ThemeToggle from '@/components/layout/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/firebase';

const TOTAL_STEPS = 4;

function OnboardingWizard() {
  const { user } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [finishing, setFinishing] = useState(false);

  // se o usuário já passou pelo onboarding antes (ex: deslogou e logou nesse
  // navegador de novo), pula direto pro dashboard em vez de mostrar tudo de novo
  useEffect(() => {
    let active = true;
    async function checkStatus() {
      if (!user) return; // guarda defensiva — ver contexts/AuthContext.jsx
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (!active) return;
      if (snap.exists() && snap.data().onboardingCompleted) {
        router.replace('/inicio');
        return;
      }
      setCheckingStatus(false);
    }
    checkStatus();
    return () => {
      active = false;
    };
  }, [user, router]);

  async function ensureDefaultGroup() {
    // mesma regra do ensureUserHasGroup() no webhook do Telegram — aqui é
    // a primeira vez que ela roda pra esse usuário, então na prática
    // sempre vai criar o "Geral" (só não cria se por algum motivo o
    // usuário já tiver um grupo, ex: veio de um fluxo futuro diferente)
    const groupsSnap = await getDocs(collection(db, 'users', user.uid, 'groups'));
    if (groupsSnap.empty) {
      await addDoc(collection(db, 'users', user.uid, 'groups'), {
        name: 'Geral',
        icon: '🌱',
        color: '#3F7A56',
        createdAt: serverTimestamp(),
      });
    }
  }

  async function handleFinish() {
    setFinishing(true);
    try {
      await ensureDefaultGroup();
      // setDoc + merge (em vez de updateDoc) porque, se essa conta veio de
      // uma tentativa de cadastro anterior que falhou antes das Security
      // Rules serem publicadas, o documento em users/{uid} pode nunca ter
      // sido criado — updateDoc exige que o doc já exista, e falharia
      // nesse caso. Incluímos name/email de novo aqui como rede de
      // segurança, porque a regra de criação exige os dois preenchidos.
      await setDoc(
        doc(db, 'users', user.uid),
        {
          name: user.displayName || user.email || 'Usuário',
          email: user.email || '',
          onboardingCompleted: true,
        },
        { merge: true }
      );
      router.push('/inicio');
    } finally {
      setFinishing(false);
    }
  }

  function next() {
    if (step < TOTAL_STEPS) setStep(step + 1);
    else handleFinish();
  }
  function prev() {
    if (step > 1) setStep(step - 1);
  }

  if (checkingStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-5 py-10">
      <ThemeToggle className="fixed right-5 top-5" />

      <div className="w-full max-w-[520px]">
        <div className="mb-5 flex gap-1.5">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-ink' : 'bg-surface-muted'}`}
            />
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-surface p-8">
          {step === 1 && (
            <StepShell icon="👋" title={`Bem-vindo ao Foco, ${user.displayName || ''}`}>
              <p className="mb-0 text-sm leading-relaxed text-ink-soft">
                Antes de começar, um passo a passo rápido — leva menos de 1 minuto e evita
                confusão depois.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                O Foco te ajuda a capturar tudo que precisa ser feito, organizar por
                prioridade, e revisar sua semana sem transformar isso numa segunda ocupação.
              </p>
            </StepShell>
          )}

          {step === 2 && (
            <StepShell icon="🧭" title="Como o Foco funciona">
              <p className="mb-5 text-sm text-ink-soft">
                Quatro peças, uma vez que você entende, o resto é intuitivo.
              </p>
              <FeatureRow icon="✅" title="Tarefas" desc="Prioridade, status e data de vencimento — cada uma pertence a UM grupo." />
              <FeatureRow icon="🏷️" title="Grupos" desc="Suas áreas da vida (Trabalho, Pessoal...). Toda tarefa precisa estar em um." />
              <FeatureRow icon="💬" title="Telegram" desc="Opcional: crie tarefas mandando mensagem pro bot, de qualquer lugar." />
              <FeatureRow icon="🔄" title="Revisão semanal" desc="Um ritual guiado pra fechar a semana e planejar a próxima." last />
            </StepShell>
          )}

          {step === 3 && (
            <StepShell icon="📋" title="Regras rápidas">
              <p className="mb-5 text-sm text-ink-soft">
                Coisas que vão te poupar tempo de descobrir sozinho.
              </p>
              <RuleItem n={1}>
                Toda tarefa precisa de um grupo — se você não escolher, cai no grupo &quot;Geral&quot;.
              </RuleItem>
              <RuleItem n={2}>
                Escrever &quot;amanhã 18h alta&quot; no campo de tarefa já cria com data, hora e
                prioridade certas — não precisa preencher campo por campo.
              </RuleItem>
              <RuleItem n={3}>
                Tarefas recorrentes não se repetem sozinhas — ao concluir, o Foco pergunta se
                quer criar a próxima.
              </RuleItem>
              <RuleItem n={4} last>
                O Foco é gratuito, sem pegadinha, por enquanto.
              </RuleItem>
            </StepShell>
          )}

          {step === 4 && (
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-100 text-2xl">
                🎉
              </div>
              <h2 className="mb-2 text-xl font-bold">Tudo pronto</h2>
              <p className="text-sm leading-relaxed text-ink-soft">
                Vamos criar um grupo &quot;Geral&quot; pra você começar. Pode renomear ou criar
                outros a qualquer momento em Grupos.
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
            <button
              type="button"
              onClick={prev}
              disabled={step === 1}
              className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink disabled:opacity-35"
            >
              ← Voltar
            </button>

            {step < TOTAL_STEPS && (
              <button
                type="button"
                onClick={() => setStep(TOTAL_STEPS)}
                className="text-xs font-semibold text-ink-faint"
              >
                Pular introdução
              </button>
            )}

            <button
              type="button"
              onClick={next}
              disabled={finishing}
              className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg disabled:opacity-60"
            >
              {step === TOTAL_STEPS ? (finishing ? 'Preparando...' : 'Começar a usar →') : 'Próximo →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepShell({ icon, title, children }) {
  return (
    <div>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-2xl">
        {icon}
      </div>
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      {children}
    </div>
  );
}

function FeatureRow({ icon, title, desc, last = false }) {
  return (
    <div className={`flex gap-3 ${last ? '' : 'mb-4'}`}>
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-surface-muted text-sm">
        {icon}
      </div>
      <div>
        <div className="mb-0.5 text-sm font-bold">{title}</div>
        <div className="text-xs leading-relaxed text-ink-soft">{desc}</div>
      </div>
    </div>
  );
}

function RuleItem({ n, children, last = false }) {
  return (
    <div className={`flex items-start gap-2.5 text-sm ${last ? '' : 'mb-3.5'}`}>
      <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md bg-red-100 text-[11px] font-bold text-red">
        {n}
      </span>
      <span>{children}</span>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <RequireAuth requireVerified>
      <OnboardingWizard />
    </RequireAuth>
  );
}
