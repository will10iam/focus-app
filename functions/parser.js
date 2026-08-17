/**
 * parser.js
 * ---------------------------------------------------------------------------
 * Extrai título, prioridade, grupo, recorrência e data/hora de um texto livre
 * em português, escrito pelo usuário (criação rápida no app) ou recebido via
 * Telegram.
 *
 * 100% regras próprias, sem chamada a API paga e sem depender de bibliotecas
 * de NLP com suporte apenas parcial a PT-BR (ex: chrono-node).
 *
 * IMPORTANTE: todas as regexes usam lookaround (?<![\p{L}\p{N}_])...(?![\p{L}\p{N}_])
 * no lugar de \b. O \b nativo do JS só reconhece [A-Za-z0-9_] como "caractere
 * de palavra", então falha silenciosamente em palavras com acento como
 * "amanhã" ou "às" (o \b não fecha a fronteira depois de uma letra acentuada).
 * A flag 'u' + \p{L}/\p{N} (Unicode) resolve isso corretamente.
 *
 * Uso:
 *   const { parseQuickText } = require('./parser');
 *   const result = parseQuickText('pagar boleto amanhã 18h alta', {
 *     now: new Date(),
 *     userGroups: [{ id: 'g1', name: 'Pessoal' }, { id: 'g2', name: 'Trabalho' }],
 *   });
 * ---------------------------------------------------------------------------
 */

// Fronteira de palavra "Unicode-safe" — usar no lugar de \b em todo o arquivo.
const B_START = '(?<![\\p{L}\\p{N}_])';
const B_END = '(?![\\p{L}\\p{N}_])';
function wb(source) {
  return new RegExp(B_START + source + B_END, 'iu');
}

const WEEKDAYS_NO_ACCENT = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MONTHS_NO_ACCENT = ['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAccents(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function atMidnight(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function cut(text, match) {
  return (text.slice(0, match.index) + text.slice(match.index + match[0].length))
    .replace(/\s+/g, ' ')
    .trim();
}

// -----------------------------------------------------------------------
// 1. PRIORIDADE
// -----------------------------------------------------------------------
const PRIORITY_PATTERNS = [
  { regex: wb('urgente'), value: 'urgente' },
  { regex: wb('alta(\\s+prioridade)?'), value: 'alta' },
  { regex: wb('m[eé]dia(\\s+prioridade)?'), value: 'media' },
  { regex: wb('baixa(\\s+prioridade)?'), value: 'baixa' },
];

function extractPriority(text) {
  for (const p of PRIORITY_PATTERNS) {
    const match = text.match(p.regex);
    if (match) {
      return { priority: p.value, remaining: cut(text, match) };
    }
  }
  return { priority: null, remaining: text };
}

// -----------------------------------------------------------------------
// 2. RECORRÊNCIA (Opção B — só marca o tipo, não gera ocorrências sozinha)
// -----------------------------------------------------------------------
const RECURRENCE_PATTERNS = [
  { regex: wb('todo\\s+dia|diariamente|di[aá]rio'), value: 'daily' },
  { regex: wb('toda\\s+semana|semanalmente|semanal'), value: 'weekly' },
  { regex: wb('todo\\s+m[eê]s|mensalmente|mensal'), value: 'monthly' },
  // "toda segunda", "toda segunda-feira", "todo sábado"...
  { regex: wb('tod[ao]\\s+(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)(-feira)?'), value: 'weekly' },
];

function extractRecurrence(text) {
  for (const r of RECURRENCE_PATTERNS) {
    const match = text.match(r.regex);
    if (match) {
      return { recurrence: { type: r.value }, remaining: cut(text, match) };
    }
  }
  return { recurrence: { type: 'none' }, remaining: text };
}

// -----------------------------------------------------------------------
// 3. GRUPO (casa com o nome de um grupo já existente do usuário)
// -----------------------------------------------------------------------
function extractGroup(text, userGroups = []) {
  // ordena do nome mais longo pro mais curto, pra "Trabalho Freelance"
  // não ser cortado por um grupo chamado só "Trabalho"
  const sorted = [...userGroups].sort((a, b) => b.name.length - a.name.length);
  for (const g of sorted) {
    const regex = wb(escapeRegex(g.name));
    const match = text.match(regex);
    if (match) {
      return { groupId: g.id, remaining: cut(text, match) };
    }
  }
  return { groupId: null, remaining: text };
}

// -----------------------------------------------------------------------
// 4. HORA (ex: "18h", "18h30", "9:00", "às 14h", "meio-dia", "meia-noite")
// -----------------------------------------------------------------------
function extractTime(text) {
  let match = text.match(wb('meio[-\\s]?dia'));
  if (match) return { time: { hour: 12, minute: 0 }, remaining: cut(text, match) };

  match = text.match(wb('meia[-\\s]?noite'));
  if (match) return { time: { hour: 0, minute: 0 }, remaining: cut(text, match) };

  // "14:30", "9:00" — com ou sem "às" antes
  match = text.match(wb('(?:às?\\s*)?([01]?\\d|2[0-3]):([0-5]\\d)'));
  if (match) {
    return { time: { hour: Number(match[1]), minute: Number(match[2]) }, remaining: cut(text, match) };
  }

  // "14h30", "9h", "18h" — com ou sem "às" antes
  match = text.match(wb('(?:às?\\s*)?([01]?\\d|2[0-3])h(\\d{2})?'));
  if (match) {
    return { time: { hour: Number(match[1]), minute: match[2] ? Number(match[2]) : 0 }, remaining: cut(text, match) };
  }

  return { time: null, remaining: text };
}

// -----------------------------------------------------------------------
// 5. DATA (relativa: hoje/amanhã/depois de amanhã/dia da semana/semana que
//    vem; explícita: "dia 15", "15/08", "15/08/2026", "15 de agosto")
// -----------------------------------------------------------------------
function extractDate(text, now) {
  const today = atMidnight(now);

  // "depois de amanhã" tem que vir ANTES de "amanhã" sozinho
  let match = text.match(wb('depois\\s+de\\s+amanh[aã]'));
  if (match) {
    const d = new Date(today);
    d.setDate(d.getDate() + 2);
    return { date: d, remaining: cut(text, match) };
  }

  match = text.match(wb('hoje'));
  if (match) return { date: new Date(today), remaining: cut(text, match) };

  match = text.match(wb('amanh[aã]'));
  if (match) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return { date: d, remaining: cut(text, match) };
  }

  // "semana que vem" sozinho, sem dia da semana junto → cai pra daqui 7 dias
  match = text.match(wb('semana\\s+que\\s+vem|pr[oó]xima\\s+semana'));
  if (match) {
    const d = new Date(today);
    d.setDate(d.getDate() + 7);
    return { date: d, remaining: cut(text, match) };
  }

  // dia da semana, com ou sem "próxima/próximo" e "-feira"
  match = text.match(wb('(pr[oó]xim[ao]\\s+)?(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)(-feira)?'));
  if (match) {
    const isNext = !!match[1];
    const nameNoAccent = stripAccents(match[2].toLowerCase());
    const targetIdx = WEEKDAYS_NO_ACCENT.indexOf(nameNoAccent);
    if (targetIdx !== -1) {
      const d = new Date(today);
      const todayIdx = d.getDay();
      let diff = (targetIdx - todayIdx + 7) % 7;
      if (diff === 0) diff = isNext ? 7 : 0; // "segunda" numa segunda = hoje; "próxima segunda" = +7
      else if (isNext) diff += 7; // "próxima terça" pula a desta semana
      d.setDate(d.getDate() + diff);
      return { date: d, remaining: cut(text, match) };
    }
  }

  // "dia 15" (assume mês/ano atual, ou o próximo mês se o dia já passou)
  match = text.match(wb('dia\\s+(\\d{1,2})'));
  if (match) {
    const day = Number(match[1]);
    let d = new Date(today.getFullYear(), today.getMonth(), day);
    if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, day);
    return { date: d, remaining: cut(text, match) };
  }

  // "15/08" ou "15/08/2026"
  match = text.match(wb('(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?'));
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    let year = match[3] ? Number(match[3]) : today.getFullYear();
    if (year < 100) year += 2000;
    let d = new Date(year, month, day);
    if (!match[3] && d < today) d = new Date(year + 1, month, day);
    return { date: d, remaining: cut(text, match) };
  }

  // "15 de agosto" ou "15 de agosto de 2026"
  const monthNames = MONTHS.map(escapeRegex).join('|') + '|' + MONTHS_NO_ACCENT.join('|');
  match = text.match(wb(`(\\d{1,2})\\s+de\\s+(${monthNames})(?:\\s+de\\s+(\\d{4}))?`));
  if (match) {
    const day = Number(match[1]);
    const monthNameNoAccent = stripAccents(match[2].toLowerCase());
    const monthIdx = MONTHS_NO_ACCENT.indexOf(monthNameNoAccent);
    let year = match[3] ? Number(match[3]) : today.getFullYear();
    let d = new Date(year, monthIdx, day);
    if (!match[3] && d < today) d = new Date(year + 1, monthIdx, day);
    return { date: d, remaining: cut(text, match) };
  }

  return { date: null, remaining: text };
}

// -----------------------------------------------------------------------
// FUNÇÃO PRINCIPAL
// -----------------------------------------------------------------------
/**
 * @param {string} rawText            texto digitado pelo usuário
 * @param {object} opts
 * @param {Date}   [opts.now]         data de referência (default: agora)
 * @param {Array}  [opts.userGroups]  [{ id, name }] grupos do usuário, pra reconhecer no texto
 * @returns {{
 *   title: string,
 *   dueAt: Date|null,
 *   priority: 'baixa'|'media'|'alta'|'urgente'|null,
 *   groupId: string|null,
 *   recurrence: { type: 'none'|'daily'|'weekly'|'monthly' },
 *   confidence: { date: boolean, time: boolean, priority: boolean, group: boolean }
 * }}
 */
function parseQuickText(rawText, opts = {}) {
  const now = opts.now || new Date();
  const userGroups = opts.userGroups || [];

  let working = rawText.trim();

  const priorityResult = extractPriority(working);
  working = priorityResult.remaining;

  const recurrenceResult = extractRecurrence(working);
  working = recurrenceResult.remaining;

  const groupResult = extractGroup(working, userGroups);
  working = groupResult.remaining;

  const timeResult = extractTime(working);
  working = timeResult.remaining;

  const dateResult = extractDate(working, now);
  working = dateResult.remaining;

  // remove conectores soltos que sobraram (ex: "às", "de", hífens duplicados)
  const title = working
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '')
    .trim();

  let dueAt = null;
  if (dateResult.date) {
    dueAt = new Date(dateResult.date);
    if (timeResult.time) {
      dueAt.setHours(timeResult.time.hour, timeResult.time.minute, 0, 0);
    }
  } else if (timeResult.time) {
    // só hora, sem data → assume hoje (ou amanhã, se a hora já passou)
    dueAt = new Date(now);
    dueAt.setHours(timeResult.time.hour, timeResult.time.minute, 0, 0);
    if (dueAt < now) dueAt.setDate(dueAt.getDate() + 1);
  }

  return {
    title: title || rawText.trim(), // nunca devolve título vazio
    dueAt,
    priority: priorityResult.priority,
    groupId: groupResult.groupId,
    recurrence: recurrenceResult.recurrence,
    confidence: {
      date: !!dateResult.date,
      time: !!timeResult.time,
      priority: !!priorityResult.priority,
      group: !!groupResult.groupId,
    },
  };
}

module.exports = { parseQuickText };
