/**
 * cronNotifications.js
 * ---------------------------------------------------------------------------
 * Duas Cloud Functions agendadas (Firebase Functions v2, onSchedule):
 *
 *   1) sendDueReminders   → roda a cada 5 minutos, avisa (Telegram + push)
 *                           quando uma tarefa vence
 *   2) sendDailySummary   → roda 1x por dia às 7h (horário de Brasília),
 *                           manda a lista de tarefas do dia via Telegram
 *
 * AJUSTES NO MODELO DE DADOS (em relação ao modelo-dados-firestore.md):
 *
 *   tasks/{taskId}
 *     + remindedAt: Timestamp | null
 *       Marca quando o lembrete de vencimento já foi disparado, pra evitar
 *       reenviar a cada execução do cron (ele roda a cada 5 min, então sem
 *       essa marca a mesma tarefa vencida geraria um aviso novo toda vez).
 *
 *   users/{uid}/fcmTokens/{tokenId}
 *     { token: string, platform: 'web', createdAt: Timestamp }
 *     Um usuário pode ter mais de um token (ex: abriu o PWA em dois
 *     dispositivos diferentes) — por isso é subcoleção, e não um campo único.
 *
 * LEMBRETE COM OFFSET (15 min antes, 1h antes...):
 *   O disparo é baseado em `remindAt` (calculado em ./reminders.js a partir
 *   de `dueAt` menos o offset escolhido), não mais direto em `dueAt`. Toda
 *   tarefa guarda os três campos: `reminder` (a chave escolhida, ex:
 *   "15min"), `remindAt` (o Timestamp já calculado) e `remindedAt` (quando
 *   o aviso foi realmente enviado, pra não duplicar).
 * ---------------------------------------------------------------------------
 */

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { REMINDER_LABELS } = require('./reminders');

if (getApps().length === 0) initializeApp();
const db = getFirestore();
const messaging = getMessaging();

const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');

// ---------------------------------------------------------------------------
// 1) LEMBRETES DE VENCIMENTO — a cada 5 minutos
// ---------------------------------------------------------------------------
const sendDueReminders = onSchedule(
  { schedule: 'every 5 minutes', secrets: [TELEGRAM_BOT_TOKEN] },
  async () => {
    const now = Timestamp.now();

    // tarefas cujo horário de lembrete (remindAt = dueAt - offset) já chegou,
    // ainda não concluídas/canceladas, e que ainda não geraram lembrete.
    // collectionGroup atravessa TODOS os usuários de uma vez, então
    // precisamos filtrar por status + remindAt + remindedAt.
    // (tarefas com reminder = "none" ficam com remindAt = null; no Firestore
    // uma comparação "<=" já exclui automaticamente documentos com o campo
    // null, então elas nunca entram nessa query — sem precisar de filtro extra)
    const snap = await db
      .collectionGroup('tasks')
      .where('status', 'in', ['pendente', 'andamento'])
      .where('remindAt', '<=', now)
      .where('remindedAt', '==', null)
      .get();

    if (snap.empty) return;

    // agrupa por usuário pra não buscar o doc do usuário 1x por tarefa
    const tasksByUid = new Map();
    for (const doc of snap.docs) {
      const uid = doc.ref.parent.parent.id; // users/{uid}/tasks/{taskId} -> uid
      if (!tasksByUid.has(uid)) tasksByUid.set(uid, []);
      tasksByUid.get(uid).push(doc);
    }

    await Promise.all(
      Array.from(tasksByUid.entries()).map(([uid, taskDocs]) => notifyUserTasks(uid, taskDocs))
    );
  }
);

async function notifyUserTasks(uid, taskDocs) {
  const userSnap = await db.collection('users').doc(uid).get();
  if (!userSnap.exists) return;
  const user = userSnap.data();

  const pushEnabled = user.notifications && user.notifications.pushEnabled;
  const telegramEnabled =
    user.telegram && user.telegram.linked && user.telegram.remindersEnabled;

  let fcmTokens = [];
  if (pushEnabled) {
    const tokensSnap = await db.collection('users').doc(uid).collection('fcmTokens').get();
    fcmTokens = tokensSnap.docs.map((d) => d.data().token);
  }

  for (const taskDoc of taskDocs) {
    const task = taskDoc.data();

    const dueTime = task.dueAt
      ? task.dueAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : null;
    const reminderText =
      task.reminder === 'on_time' || !task.reminder
        ? `⏰ *${task.title}* vence agora${dueTime ? ` (${dueTime})` : ''}.`
        : `⏰ *${task.title}* vence às ${dueTime} — ${REMINDER_LABELS[task.reminder] || 'em breve'}.`;

    if (telegramEnabled && user.telegram.chatId) {
      await sendTelegramMessage(user.telegram.chatId, reminderText);
    }

    if (pushEnabled && fcmTokens.length > 0) {
      await sendPushToTokens(fcmTokens, {
        title: 'Lembrete de tarefa',
        body: dueTime ? `${task.title} — ${dueTime}` : task.title,
      });
    }

    // marca como lembrado, senão a próxima execução (5 min depois) manda de novo
    await taskDoc.ref.update({ remindedAt: FieldValue.serverTimestamp() });
  }
}

// ---------------------------------------------------------------------------
// 2) RESUMO DIÁRIO — 1x por dia, 7h (horário de Brasília)
// ---------------------------------------------------------------------------
const sendDailySummary = onSchedule(
  { schedule: '0 7 * * *', timeZone: 'America/Sao_Paulo', secrets: [TELEGRAM_BOT_TOKEN] },
  async () => {
    const usersSnap = await db
      .collection('users')
      .where('telegram.linked', '==', true)
      .where('telegram.dailySummaryEnabled', '==', true)
      .get();

    await Promise.all(usersSnap.docs.map((userDoc) => sendSummaryToUser(userDoc)));
  }
);

async function sendSummaryToUser(userDoc) {
  const user = userDoc.data();
  const uid = userDoc.id;

  const { start, end } = todayRange();
  const tasksSnap = await db
    .collection('users')
    .doc(uid)
    .collection('tasks')
    .where('dueAt', '>=', start)
    .where('dueAt', '<=', end)
    .where('status', '!=', 'cancelada')
    .get();

  const message = buildDailySummaryMessage(tasksSnap.docs.map((d) => d.data()));
  await sendTelegramMessage(user.telegram.chatId, message);
}

function todayRange(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { start: Timestamp.fromDate(start), end: Timestamp.fromDate(end) };
}

function buildDailySummaryMessage(tasks) {
  if (tasks.length === 0) {
    return '☀️ Bom dia! Você não tem nada agendado pra hoje.';
  }
  const lines = [`☀️ Bom dia! Você tem ${tasks.length} tarefa(s) hoje:`, ''];
  for (const t of tasks) {
    const time = t.dueAt ? t.dueAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    const check = t.status === 'concluida' ? '✅' : '▫️';
    lines.push(`${check} ${t.title}${time ? ` — ${time}` : ''}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// TELEGRAM BOT API
// ---------------------------------------------------------------------------
async function sendTelegramMessage(chatId, text) {
  const token = TELEGRAM_BOT_TOKEN.value();
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
  });
  if (!response.ok) {
    console.error('Falha ao enviar mensagem no Telegram:', await response.text());
  }
}

// ---------------------------------------------------------------------------
// FIREBASE CLOUD MESSAGING (push)
// ---------------------------------------------------------------------------
async function sendPushToTokens(tokens, { title, body }) {
  if (tokens.length === 0) return;
  try {
    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: { title, body },
    });
    // tokens inválidos (ex: usuário desinstalou/limpou o navegador) devem
    // ser removidos, senão a cada envio a function tenta de novo à toa
    response.responses.forEach((r, i) => {
      if (!r.success && r.error && r.error.code === 'messaging/registration-token-not-registered') {
        console.log('Token FCM inválido, deveria ser removido:', tokens[i]);
        // (remoção real: precisa saber o uid/tokenId aqui — ver nota abaixo)
      }
    });
  } catch (err) {
    console.error('Falha ao enviar push:', err);
  }
}

module.exports = {
  sendDueReminders,
  sendDailySummary,
  // exportados à parte só pra permitir teste unitário sem subir as functions inteiras
  buildDailySummaryMessage,
  todayRange,
};
