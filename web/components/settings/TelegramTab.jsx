'use client';

import { useState } from 'react';
import { doc, setDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '@/lib/firebase';
import firebaseApp from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useUserDoc } from '@/hooks/useUserDoc';
import { Card, ToggleRow } from './shared';

function generateLinkCode() {
  // sem caracteres ambíguos (0/O, 1/I/L) pra evitar erro de digitação no Telegram
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export default function TelegramTab() {
  const { user } = useAuth();
  const { data: userDoc, loading } = useUserDoc();
  const [generatedCode, setGeneratedCode] = useState('');
  const [generating, setGenerating] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [error, setError] = useState('');

  const telegram = userDoc?.telegram || {};
  const linked = !!telegram.linked;

  async function handleGenerateCode() {
    setError('');
    setGenerating(true);
    try {
      const code = generateLinkCode();
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000));
      // permitido pelas Security Rules: o client só pode criar um linkCode
      // pra si mesmo (request.resource.data.uid == request.auth.uid)
      await setDoc(doc(db, 'linkCodes', code), { uid: user.uid, expiresAt });
      setGeneratedCode(code);
    } catch {
      setError('Não foi possível gerar o código agora.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleUnlink() {
    setError('');
    setUnlinking(true);
    try {
      const functions = getFunctions(firebaseApp);
      const unlinkTelegramFn = httpsCallable(functions, 'unlinkTelegram');
      await unlinkTelegramFn();
    } catch {
      setError('Não foi possível desvincular agora. Tente de novo.');
    } finally {
      setUnlinking(false);
    }
  }

  async function toggleReminders(value) {
    await updateDoc(doc(db, 'users', user.uid), { 'telegram.remindersEnabled': value });
  }
  async function toggleDailySummary(value) {
    await updateDoc(doc(db, 'users', user.uid), { 'telegram.dailySummaryEnabled': value });
  }

  if (loading) {
    return <div className="py-8 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Conexão Telegram"
        sub={linked ? 'Sua conta está vinculada.' : 'Vincule sua conta para criar tarefas pelo chat.'}
      >
        {error && <p className="mb-3 text-xs font-semibold text-red">{error}</p>}

        {linked ? (
          <>
            <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-bg px-4 py-3">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-ink-faint">Status</div>
                <div className="text-sm font-bold text-green">Conectado</div>
              </div>
              <button
                type="button"
                onClick={handleUnlink}
                disabled={unlinking}
                className="rounded-lg border border-red-100 bg-surface px-3.5 py-2 text-xs font-bold text-red disabled:opacity-60"
              >
                {unlinking ? 'Desvinculando...' : 'Desvincular'}
              </button>
            </div>
            <ToggleRow
              label="Lembretes de tarefas"
              desc="Aviso no Telegram quando uma tarefa vencer."
              checked={!!telegram.remindersEnabled}
              onChange={toggleReminders}
            />
            <ToggleRow
              label="Resumo diário"
              desc="Receba suas tarefas do dia toda manhã pelo Telegram."
              checked={!!telegram.dailySummaryEnabled}
              onChange={toggleDailySummary}
            />
          </>
        ) : (
          <>
            {generatedCode ? (
              <div className="rounded-lg border border-border bg-bg p-4 text-center">
                <div className="mb-1 text-[11px] uppercase tracking-wide text-ink-faint">Seu código</div>
                <div className="mb-3 font-mono text-2xl font-bold tracking-widest">{generatedCode}</div>
                <p className="text-xs text-ink-soft">
                  Envie <span className="font-mono font-semibold">/start {generatedCode}</span> pro bot
                  no Telegram. Válido por 10 minutos.
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGenerateCode}
                disabled={generating}
                className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg disabled:opacity-60"
              >
                {generating ? 'Gerando...' : 'Conectar'}
              </button>
            )}
          </>
        )}
      </Card>

      <Card title="Como funciona">
        <ol className="flex flex-col gap-2.5 text-xs text-ink-soft">
          <li className="flex gap-2">
            <Num>1</Num> Clique em &quot;Conectar&quot; pra gerar seu código único.
          </li>
          <li className="flex gap-2">
            <Num>2</Num> Abra o Telegram e envie o código pro bot.
          </li>
          <li className="flex gap-2">
            <Num>3</Num> Pronto! Suas mensagens viram tarefas dentro da sua conta.
          </li>
        </ol>
      </Card>
    </div>
  );
}

function Num({ children }) {
  return (
    <span className="flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-full bg-surface-muted text-[10.5px] font-bold text-ink">
      {children}
    </span>
  );
}
