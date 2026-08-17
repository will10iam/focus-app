/**
 * reminders.js
 * ---------------------------------------------------------------------------
 * Módulo pequeno e compartilhado entre o webhook do Telegram, o formulário
 * do app e o cron de lembretes — assim as três pontas usam exatamente a
 * mesma tabela de offsets, sem duplicar a lógica em cada lugar.
 * ---------------------------------------------------------------------------
 */

const REMINDER_OFFSETS_MINUTES = {
  none: null,      // não lembrar
  on_time: 0,       // no horário do vencimento
  '5min': 5,
  '10min': 10,
  '15min': 15,
  '30min': 30,
  '1hour': 60,
  '1day': 1440,
};

const REMINDER_LABELS = {
  none: 'Não lembrar',
  on_time: 'No horário',
  '5min': '5 minutos antes',
  '10min': '10 minutos antes',
  '15min': '15 minutos antes',
  '30min': '30 minutos antes',
  '1hour': '1 hora antes',
  '1day': '1 dia antes',
};

/**
 * @param {Date|null} dueAtDate
 * @param {string} reminderKey  uma das chaves de REMINDER_OFFSETS_MINUTES
 * @returns {Date|null}
 */
function computeRemindAt(dueAtDate, reminderKey) {
  if (!dueAtDate) return null; // sem data de vencimento, não tem o que lembrar
  const offset = REMINDER_OFFSETS_MINUTES[reminderKey];
  if (offset === null || offset === undefined) return null; // "none" ou chave inválida
  return new Date(dueAtDate.getTime() - offset * 60000);
}

module.exports = { REMINDER_OFFSETS_MINUTES, REMINDER_LABELS, computeRemindAt };
