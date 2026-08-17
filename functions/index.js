/**
 * index.js
 * ---------------------------------------------------------------------------
 * Ponto de entrada que o Firebase Functions espera (`firebase deploy --only
 * functions` procura exports aqui). Só reexporta o que já foi implementado
 * nos outros arquivos — a lógica de verdade fica em cada um deles.
 * ---------------------------------------------------------------------------
 */

const { telegramWebhook } = require('./telegramWebhook');
const { sendDueReminders, sendDailySummary } = require('./cronNotifications');
const { deleteGroup } = require('./deleteGroup');
const { unlinkTelegram } = require('./unlinkTelegram');
const { sendTestNotification } = require('./sendTestNotification');

module.exports = {
  telegramWebhook,
  sendDueReminders,
  sendDailySummary,
  deleteGroup,
  unlinkTelegram,
  sendTestNotification,
};
