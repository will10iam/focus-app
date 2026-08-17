/**
 * telegramWebhook.js
 * ---------------------------------------------------------------------------
 * Cloud Function (Firebase Functions v2, HTTPS) que recebe os updates do
 * bot do Telegram via webhook.
 *
 * Dois fluxos:
 *   1) "/start CÓDIGO"  → vincula o chat do Telegram à conta do usuário
 *   2) qualquer outro texto → interpreta com parseQuickText() e cria a tarefa
 *
 * NOTA SOBRE A VERSÃO DO firebase-admin:
 *   A partir da v13/v14, o pacote `firebase-admin` deixou de expor o
 *   namespace monolítico antigo (`admin.firestore()`, `admin.apps`,
 *   `admin.firestore.FieldValue`...). Agora os imports são modulares:
 *   `firebase-admin/app` e `firebase-admin/firestore`. Este arquivo já usa
 *   a forma modular correta — testei localmente contra a v14.2.0 pra
 *   confirmar que os nomes de função batem antes de te entregar.
 *
 * Pré-requisitos de configuração (fora deste arquivo):
 *   - Secret TELEGRAM_BOT_TOKEN        → token do bot, gerado pelo @BotFather
 *   - Secret TELEGRAM_WEBHOOK_SECRET   → string aleatória, definida por você
 *   - Registrar o webhook uma vez rodando:
 *       curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=<URL_DA_FUNCTION>&secret_token=<TELEGRAM_WEBHOOK_SECRET>"
 *     O secret_token faz o Telegram mandar o header
 *     "X-Telegram-Bot-Api-Secret-Token" em toda chamada, e é assim que a
 *     function confirma que a requisição realmente veio do Telegram (e não
 *     de qualquer um que descubra a URL da function).
 * ---------------------------------------------------------------------------
 */

const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { parseQuickText } = require('./parser');
const { computeRemindAt, REMINDER_LABELS } = require('./reminders');

if (getApps().length === 0) initializeApp();
const db = getFirestore();

const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');
const TELEGRAM_WEBHOOK_SECRET = defineSecret('TELEGRAM_WEBHOOK_SECRET');

// ---------------------------------------------------------------------------
// ENTRY POINT
// ---------------------------------------------------------------------------
const telegramWebhook = onRequest(
  { secrets: [TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET] },
  async (req, res) => {
    // 1. confirma que a chamada veio mesmo do Telegram
    const secretHeader = req.get('X-Telegram-Bot-Api-Secret-Token');
    if (secretHeader !== TELEGRAM_WEBHOOK_SECRET.value()) {
      res.status(401).send('unauthorized');
      return;
    }

    const message = req.body && req.body.message;
    const callbackQuery = req.body && req.body.callback_query;

    // cliques em botões inline (ex: escolha de lembrete) chegam como
    // callback_query, não como message — é um tipo de update diferente
    if (callbackQuery) {
      try {
        await handleCallbackQuery(callbackQuery);
      } catch (err) {
        console.error('Erro ao processar callback_query:', err);
      }
      res.status(200).send('ok');
      return;
    }

    // o Telegram manda outros tipos de update (edited_message...)
    // que a gente simplesmente ignora por enquanto — mas sempre respondendo 200,
    // senão o Telegram acha que falhou e fica reenviando o mesmo update.
    if (!message || !message.text) {
      res.status(200).send('ok');
      return;
    }

    const chatId = String(message.chat.id);
    const text = message.text.trim();

    try {
      if (text.startsWith('/start')) {
        await handleStart(chatId, text);
      } else {
        await handleTaskMessage(chatId, text);
      }
    } catch (err) {
      console.error('Erro no webhook do Telegram:', err);
      await sendTelegramMessage(
        chatId,
        '⚠️ Algo deu errado ao processar sua mensagem. Tente novamente em instantes.'
      );
    }

    res.status(200).send('ok');
  }
);

// ---------------------------------------------------------------------------
// FLUXO 1 — VINCULAÇÃO DE CONTA
// ---------------------------------------------------------------------------
async function handleStart(chatId, text) {
  const code = extractStartCode(text);

  if (!code) {
    await sendTelegramMessage(
      chatId,
      'Olá! 👋 Pra vincular sua conta, gere um código em *Configurações → Telegram* no app e me envie: /start SEUCODIGO'
    );
    return;
  }

  const codeRef = db.collection('linkCodes').doc(code);
  const codeSnap = await codeRef.get();

  if (!codeSnap.exists) {
    await sendTelegramMessage(chatId, '❌ Código inválido ou já usado. Gere um novo em Configurações → Telegram.');
    return;
  }

  const { uid, expiresAt } = codeSnap.data();
  if (expiresAt.toDate() < new Date()) {
    await codeRef.delete();
    await sendTelegramMessage(chatId, '❌ Esse código expirou. Gere um novo em Configurações → Telegram.');
    return;
  }

  await db.collection('telegramLinks').doc(chatId).set({
    uid,
    linkedAt: FieldValue.serverTimestamp(),
  });

  await db.collection('users').doc(uid).set(
    {
      telegram: {
        linked: true,
        chatId,
        linkedAt: FieldValue.serverTimestamp(),
        remindersEnabled: true,
        dailySummaryEnabled: true,
      },
    },
    { merge: true }
  );

  await codeRef.delete(); // código de uso único, não pode ser reaproveitado

  await sendTelegramMessage(
    chatId,
    '✅ Conta vinculada! A partir de agora, é só me mandar uma mensagem que eu crio a tarefa pra você.'
  );
}

function extractStartCode(text) {
  // "/start A3F9" -> "A3F9" | "/start" sozinho -> null
  const parts = text.split(/\s+/);
  return parts[1] ? parts[1].toUpperCase() : null;
}

// ---------------------------------------------------------------------------
// FLUXO 2 — CRIAÇÃO DE TAREFA A PARTIR DE MENSAGEM LIVRE
// ---------------------------------------------------------------------------
async function handleTaskMessage(chatId, text) {
  const linkSnap = await db.collection('telegramLinks').doc(chatId).get();

  if (!linkSnap.exists) {
    await sendTelegramMessage(
      chatId,
      'Ainda não encontrei sua conta vinculada. Gere um código em Configurações → Telegram no app e envie: /start SEUCODIGO'
    );
    return;
  }

  const { uid } = linkSnap.data();

  // aqui precisamos do doc completo do usuário (não só o link), pra ler as
  // preferências de prioridade e lembrete padrão dele
  const userSnap = await db.collection('users').doc(uid).get();
  const userPrefs = (userSnap.exists && userSnap.data().preferences) || {};
  const defaultReminder = userPrefs.defaultReminder || 'on_time';
  const defaultPriority = userPrefs.defaultPriority || 'media';

  // busca os grupos do usuário pro parser reconhecer nomes de grupo no texto
  const groupsSnap = await db.collection('users').doc(uid).collection('groups').get();
  const userGroups = groupsSnap.docs.map((d) => ({ id: d.id, name: d.data().name }));

  const parsed = parseQuickText(text, { now: new Date(), userGroups });

  // se o parser não achou grupo no texto, cai no primeiro grupo chamado
  // "Geral" (o padrão do onboarding) ou, na ausência dele, no primeiro que existir
  const fallbackGroup = userGroups.find((g) => g.name === 'Geral') || userGroups[0] || null;
  const groupId = parsed.groupId || (fallbackGroup ? fallbackGroup.id : null);

  // prioridade e lembrete SEMPRE recebem um valor (nunca ficam em branco),
  // mas se não vieram do texto a gente oferece botões pra confirmar/trocar
  const appliedPriority = parsed.priority || defaultPriority;
  const remindAt = computeRemindAt(parsed.dueAt, defaultReminder);

  const taskRef = db.collection('users').doc(uid).collection('tasks').doc();
  await taskRef.set({
    title: parsed.title,
    description: '',
    groupId,
    priority: appliedPriority,
    status: 'pendente',
    dueAt: parsed.dueAt ? Timestamp.fromDate(parsed.dueAt) : null,
    reminder: defaultReminder,
    remindAt: remindAt ? Timestamp.fromDate(remindAt) : null,
    remindedAt: null,
    subtasks: [],
    recurrence: parsed.recurrence,
    source: 'telegram',
    originMessage: text,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    completedAt: null,
  });

  const needsPriority = !parsed.confidence.priority; // não veio no texto
  const needsReminder = !!parsed.dueAt; // só existe "lembrete" se existe vencimento
  const keyboard = buildTaskKeyboard(taskRef.id, { needsPriority, needsReminder });

  await sendTelegramMessage(chatId, buildConfirmationMessage(parsed, appliedPriority), keyboard);
}

function buildTaskKeyboard(taskId, { needsPriority, needsReminder }) {
  const rows = [];

  if (needsPriority) {
    rows.push([
      { text: '🟢 Baixa', callback_data: `pri:${taskId}:baixa` },
      { text: '🟡 Média', callback_data: `pri:${taskId}:media` },
    ]);
    rows.push([
      { text: '🟠 Alta', callback_data: `pri:${taskId}:alta` },
      { text: '🔴 Urgente', callback_data: `pri:${taskId}:urgente` },
    ]);
  }

  if (needsReminder) {
    rows.push([
      { text: REMINDER_LABELS.none, callback_data: `rem:${taskId}:none` },
      { text: REMINDER_LABELS.on_time, callback_data: `rem:${taskId}:on_time` },
    ]);
    rows.push([
      { text: REMINDER_LABELS['15min'], callback_data: `rem:${taskId}:15min` },
      { text: REMINDER_LABELS['1hour'], callback_data: `rem:${taskId}:1hour` },
    ]);
    rows.push([{ text: REMINDER_LABELS['1day'], callback_data: `rem:${taskId}:1day` }]);
  }

  return rows.length > 0 ? { inline_keyboard: rows } : null;
}

// ---------------------------------------------------------------------------
// FLUXO 3 — CLIQUE NUM BOTÃO (prioridade OU lembrete)
// ---------------------------------------------------------------------------
const PRIORITY_LABELS = { baixa: '🟢 Baixa', media: '🟡 Média', alta: '🟠 Alta', urgente: '🔴 Urgente' };

async function handleCallbackQuery(callbackQuery) {
  const [prefix, taskId, key] = callbackQuery.data.split(':');
  if (prefix === 'pri') return handlePriorityCallback(callbackQuery, taskId, key);
  if (prefix === 'rem') return handleReminderCallback(callbackQuery, taskId, key);
}

async function handlePriorityCallback(callbackQuery, taskId, priorityKey) {
  const owned = await getOwnedTask(callbackQuery, taskId);
  if (!owned) return;

  await owned.taskRef.update({ priority: priorityKey, updatedAt: FieldValue.serverTimestamp() });

  await finalizeCallback(callbackQuery, {
    prefix: 'pri',
    toastText: `Prioridade: ${PRIORITY_LABELS[priorityKey]}`,
    summaryLine: `🏷️ Prioridade: ${PRIORITY_LABELS[priorityKey]}`,
  });
}

async function handleReminderCallback(callbackQuery, taskId, reminderKey) {
  const owned = await getOwnedTask(callbackQuery, taskId);
  if (!owned) return;

  const dueAtDate = owned.task.dueAt ? owned.task.dueAt.toDate() : null;
  const remindAt = computeRemindAt(dueAtDate, reminderKey);

  await owned.taskRef.update({
    reminder: reminderKey,
    remindAt: remindAt ? Timestamp.fromDate(remindAt) : null,
    remindedAt: null, // reseta: se o novo horário de lembrete ainda não passou, ele deve poder disparar
    updatedAt: FieldValue.serverTimestamp(),
  });

  await finalizeCallback(callbackQuery, {
    prefix: 'rem',
    toastText: `Lembrete: ${REMINDER_LABELS[reminderKey]}`,
    summaryLine: `🔔 Lembrete: ${REMINDER_LABELS[reminderKey]}`,
  });
}

// busca a tarefa garantindo que ela pertence ao MESMO usuário vinculado a
// esse chat — não confia cegamente no callback_data (poderia ter sido
// adulterado por fora do teclado que a gente mandou)
async function getOwnedTask(callbackQuery, taskId) {
  const chatId = String(callbackQuery.message.chat.id);
  const linkSnap = await db.collection('telegramLinks').doc(chatId).get();
  if (!linkSnap.exists) {
    await answerCallbackQuery(callbackQuery.id, 'Conta não encontrada.');
    return null;
  }
  const { uid } = linkSnap.data();

  const taskRef = db.collection('users').doc(uid).collection('tasks').doc(taskId);
  const taskSnap = await taskRef.get();
  if (!taskSnap.exists) {
    await answerCallbackQuery(callbackQuery.id, 'Tarefa não encontrada.');
    return null;
  }

  return { uid, taskRef, task: taskSnap.data() };
}

// depois de responder uma seção (prioridade OU lembrete), remove só os
// botões DAQUELA seção da mensagem — se a outra seção ainda não foi
// respondida, ela continua clicável
async function finalizeCallback(callbackQuery, { prefix, toastText, summaryLine }) {
  await answerCallbackQuery(callbackQuery.id, toastText);

  const remainingKeyboard = removeKeyboardSection(callbackQuery.message.reply_markup, prefix);
  const newText = `${callbackQuery.message.text}\n\n${summaryLine}`;

  await editTelegramMessage(
    String(callbackQuery.message.chat.id),
    callbackQuery.message.message_id,
    newText,
    remainingKeyboard
  );
}

function removeKeyboardSection(currentReplyMarkup, prefixToRemove) {
  if (!currentReplyMarkup || !currentReplyMarkup.inline_keyboard) return null;
  const rows = currentReplyMarkup.inline_keyboard.filter((row) => {
    const rowPrefix = row[0] && row[0].callback_data ? row[0].callback_data.split(':')[0] : null;
    return rowPrefix !== prefixToRemove;
  });
  return rows.length > 0 ? { inline_keyboard: rows } : null;
}

function buildConfirmationMessage(parsed, appliedPriority) {
  const lines = [`✅ Tarefa criada: *${parsed.title}*`];

  if (parsed.dueAt) {
    const formatted = parsed.dueAt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      ...(parsed.confidence.time ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
    lines.push(`📅 ${formatted}`);
  }

  lines.push(`⚡ Prioridade: ${PRIORITY_LABELS[appliedPriority] || appliedPriority}`);
  if (!parsed.confidence.priority) lines.push('_(não reconhecida no texto — escolha abaixo se quiser trocar)_');

  if (parsed.recurrence.type !== 'none') lines.push(`🔁 Recorrência: ${parsed.recurrence.type}`);
  if (!parsed.confidence.group) lines.push('_(nenhum grupo reconhecido no texto — usei o grupo padrão)_');

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// TELEGRAM BOT API — envio de mensagem
// ---------------------------------------------------------------------------
async function sendTelegramMessage(chatId, text, replyMarkup) {
  const token = TELEGRAM_BOT_TOKEN.value();
  const body = { chat_id: chatId, text, parse_mode: 'Markdown' };
  if (replyMarkup) body.reply_markup = replyMarkup;

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error('Falha ao enviar mensagem no Telegram:', await response.text());
  }
  return response.json();
}

async function editTelegramMessage(chatId, messageId, text, replyMarkup) {
  const token = TELEGRAM_BOT_TOKEN.value();
  const body = { chat_id: chatId, message_id: messageId, text, parse_mode: 'Markdown' };
  // reply_markup omitido = remove os botões da mensagem original;
  // se vier preenchido (ex: ainda falta responder a outra seção), mantém
  if (replyMarkup) body.reply_markup = replyMarkup;

  const response = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error('Falha ao editar mensagem no Telegram:', await response.text());
  }
}

async function answerCallbackQuery(callbackQueryId, text) {
  const token = TELEGRAM_BOT_TOKEN.value();
  // isso tira o "relógio de carregando" do botão que o usuário clicou;
  // sem essa chamada o Telegram mostra um erro de timeout no app dele
  const response = await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
  });
  if (!response.ok) {
    console.error('Falha ao responder callback_query:', await response.text());
  }
}

module.exports = {
  telegramWebhook,
  // exportados à parte só pra permitir teste unitário sem subir a function inteira
  extractStartCode,
  buildConfirmationMessage,
  buildTaskKeyboard,
  removeKeyboardSection,
};
