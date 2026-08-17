'use client';

import { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '@/lib/firebase';
import firebaseApp from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useUserDoc } from '@/hooks/useUserDoc';
import { enablePushNotifications, disablePushNotifications } from '@/lib/fcm';
import { Card, ToggleRow } from './shared';

export default function NotificationsTab() {
  const { user } = useAuth();
  const { data: userDoc, loading } = useUserDoc();
  const [pushEnabled, setPushEnabled] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    if (userDoc?.notifications) {
      setPushEnabled(!!userDoc.notifications.pushEnabled);
      setEmailEnabled(!!userDoc.notifications.emailEnabled);
    }
  }, [userDoc]);

  async function togglePush(value) {
    setPushError('');
    setPushBusy(true);
    try {
      if (value) {
        await enablePushNotifications(user.uid);
      } else {
        await disablePushNotifications(user.uid);
      }
      await updateDoc(doc(db, 'users', user.uid), { 'notifications.pushEnabled': value });
      setPushEnabled(value);
    } catch (err) {
      // ex: permissão negada pelo usuário, navegador sem suporte a push...
      setPushError(err.message || 'Não foi possível alterar as notificações push.');
    } finally {
      setPushBusy(false);
    }
  }

  async function toggleEmail(value) {
    setEmailEnabled(value);
    await updateDoc(doc(db, 'users', user.uid), { 'notifications.emailEnabled': value });
  }

  async function handleTestNotification() {
    setTestMessage('');
    setTestBusy(true);
    try {
      const functions = getFunctions(firebaseApp);
      const sendTest = httpsCallable(functions, 'sendTestNotification');
      const result = await sendTest();
      setTestMessage(`Enviada! (${result.data.sent} dispositivo(s) alcançado(s))`);
    } catch (err) {
      // a Cloud Function devolve 'failed-precondition' se nenhum
      // dispositivo tiver token registrado ainda
      setTestMessage(err.message || 'Não foi possível enviar a notificação de teste.');
    } finally {
      setTestBusy(false);
    }
  }

  if (loading) {
    return <div className="py-8 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Notificações push"
        sub="Lembretes direto no navegador, mesmo com o app em segundo plano (PWA)."
      >
        <ToggleRow
          label="Ativar notificações neste dispositivo"
          desc="Pede permissão do navegador e registra este dispositivo pra receber avisos."
          checked={pushEnabled}
          onChange={togglePush}
          disabled={pushBusy}
        />
        {pushError && <p className="mt-2 text-xs font-semibold text-red">{pushError}</p>}

        <button
          type="button"
          onClick={handleTestNotification}
          disabled={testBusy || !pushEnabled}
          className="mt-3.5 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-bold text-ink disabled:opacity-50"
        >
          {testBusy ? 'Enviando...' : 'Enviar notificação de teste'}
        </button>
        {!pushEnabled && (
          <p className="mt-2 text-xs text-ink-faint">Ative o toggle acima primeiro.</p>
        )}
        {testMessage && <p className="mt-2 text-xs font-semibold text-ink-soft">{testMessage}</p>}
      </Card>

      <Card title="E-mail" sub="Lembretes enviados ao seu endereço de e-mail.">
        <ToggleRow
          label="Notificações por e-mail"
          desc="Receba alertas de tarefas vencendo no e-mail cadastrado."
          checked={emailEnabled}
          onChange={toggleEmail}
        />
      </Card>
    </div>
  );
}
