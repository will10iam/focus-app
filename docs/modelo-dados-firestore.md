# Modelo de dados — Firestore

## Visão geral da estrutura

```
users/{uid}                          → perfil do usuário
users/{uid}/groups/{groupId}         → grupos/tags do usuário
users/{uid}/tasks/{taskId}           → tarefas do usuário

telegramLinks/{chatId}               → mapa reverso chatId → uid (coleção top-level)
linkCodes/{code}                     → códigos temporários de vinculação Telegram
```

Tudo relacionado a um usuário fica em **subcoleções dentro de `users/{uid}`**. Isso simplifica muito as Security Rules (uma regra só cobre tudo) e já isola naturalmente os dados por usuário — importante já que o app é multiusuário.

As duas coleções top-level (`telegramLinks` e `linkCodes`) existem por uma razão técnica: quando o Telegram manda um webhook, ele só te dá o `chat_id` — não o `uid` do Firebase. Precisamos de um jeito rápido de descobrir "esse chat_id pertence a qual usuário?" sem varrer todos os usuários.

---

## `users/{uid}`

Documento único por usuário (o `uid` já vem do Firebase Auth, não precisa gerar).

```js
{
  name: "William Berbet",
  email: "developwill1@gmail.com",
  photoURL: "https://...", // ou null
  createdAt: Timestamp,

  preferences: {
    defaultPriority: "media",        // baixa | media | alta | urgente
    defaultDueDate: "none",          // none | today | tomorrow...
    defaultDuration: 60,             // minutos
    defaultReminder: "on_time",      // ex: on_time | 15min_before...
    defaultView: "list",             // list | kanban
    defaultSort: "priority",         // priority | date | created
    showCompletedTasks: true,
    alwaysShowInbox: false,
    quickCommandPrefix: "~",
    newTaskShortcut: "Alt+N"
  },

  notifications: {
    pushEnabled: true,
    emailEnabled: false
  },

  telegram: {
    linked: true,
    chatId: "5519996602839",   // duplicado aqui só pra leitura fácil no perfil
    linkedAt: Timestamp,
    remindersEnabled: true,
    dailySummaryEnabled: true
  }
}
```

> O `chatId` fica guardado tanto aqui (para exibir na tela de configurações) quanto em `telegramLinks/{chatId}` (para a Cloud Function achar o usuário rapidamente a partir da mensagem recebida).

---

## `users/{uid}/groups/{groupId}`

```js
{
  name: "Trabalho",
  icon: "💼",           // emoji
  color: "#7C3AED",      // hex
  createdAt: Timestamp,
  order: 0               // pra permitir reordenar manualmente depois
}
```

**Regra de negócio já combinada:** não permitir excluir um grupo se existir alguma tarefa com `groupId` apontando pra ele.

⚠️ **Atualização importante**: Security Rules não conseguem validar isso sozinhas — elas não fazem queries, só leem documentos específicos por caminho. Por isso, a exclusão de grupo é **bloqueada para o client** nas Security Rules (ver `firestore.rules`), e precisa passar por uma **Cloud Function Callable** (`deleteGroup`, ainda não escrita) que roda como admin, consulta se existe alguma tarefa com aquele `groupId`, e só apaga se a busca vier vazia.

O grupo "Geral" é só um documento normal criado automaticamente no primeiro login (via Cloud Function no gatilho `onCreate` do Auth, ou na primeira vez que o app detecta que o usuário não tem nenhum grupo).

---

## `users/{uid}/tasks/{taskId}`

Esse é o documento mais importante — concentra praticamente todas as regras que fechamos.

```js
{
  title: "Pagar boleto da internet",
  description: "",                  // opcional

  groupId: "abc123",                // obrigatório — referência ao grupo

  priority: "alta",                 // baixa | media | alta | urgente
  status: "pendente",               // pendente | andamento | concluida | cancelada

  dueAt: Timestamp,                 // data + hora combinadas, ou null se sem prazo

  reminder: "on_time",              // none | on_time | 5min | 10min | 15min | 30min | 1hour | 1day
  remindAt: Timestamp,              // = dueAt - offset(reminder), calculado na criação/edição; null se reminder="none" ou sem dueAt
  remindedAt: Timestamp | null,     // quando o lembrete foi de fato disparado (evita duplicar no cron)

  subtasks: [
    { id: "s1", title: "Conferir valor", done: false },
    { id: "s2", title: "Confirmar pagamento", done: true }
  ],

  recurrence: {
    type: "weekly"                  // none | daily | weekly | monthly
  },

  source: "telegram",               // app_form | app_quick_add | telegram
  originMessage: "pagar boleto amanhã 18h alta", // texto bruto, se veio de parser

  createdAt: Timestamp,
  updatedAt: Timestamp,
  completedAt: Timestamp | null
}
```

**Por que `subtasks` é um array embutido, e não uma subcoleção?**
Você decidiu que subtarefas são um checklist simples (só título + check), sem prioridade/data própria. Como sempre são lidas e escritas junto com a tarefa-pai (nunca precisam de query independente), um array dentro do próprio documento é mais eficiente — evita leituras extras no Firestore (que são cobradas por documento lido).

**Sobre a recorrência (Opção B — duplicar com 1 clique):**
O campo `recurrence.type` só serve pra mostrar o badge visual e decidir se o prompt "criar a próxima?" aparece ao concluir. Quando o usuário confirma, o client (ou uma Function) cria um **novo documento de tarefa** com `dueAt` recalculado (+1 dia / +7 dias / +1 mês) e `subtasks` zeradas — não existe um "motor de recorrência" rodando sozinho em background.

**Sobre `reminder` / `remindAt` / `remindedAt`:**
O usuário escolhe o lembrete (ex: "15 minutos antes") no formulário completo da tarefa, com valor padrão puxado de `users/{uid}.preferences.defaultReminder`. `remindAt` é sempre recalculado no momento em que a tarefa é criada ou editada (`dueAt` ou `reminder` mudou → recalcula `remindAt`). O cron de lembretes consulta só por `remindAt`, nunca por `dueAt` diretamente — isso é o que permite o mesmo mecanismo cobrir tanto "no horário" quanto "15 minutos antes" sem lógica duplicada. Ver `reminders.js` e `cronNotifications.js`.

**Cálculo de "Esperando" (atrasada):**
Não é um campo salvo — é calculado na hora da leitura: `dueAt < now() AND status != 'concluida' AND status != 'cancelada'`. Isso vira uma query Firestore composta (precisa de índice composto `status` + `dueAt`, o Firestore vai te avisar disso no console quando você rodar a query pela primeira vez).

---

## `users/{uid}/fcmTokens/{tokenId}`

```js
{
  token: "eH7x...",        // token do dispositivo, gerado pelo Firebase Cloud Messaging
  platform: "web",
  createdAt: Timestamp
}
```

Subcoleção (não um campo único) porque o mesmo usuário pode abrir o PWA em mais de um dispositivo/aba — cada um gera seu próprio token. O cron de lembretes (`cronNotifications.js`) lê todos os tokens do usuário e manda a notificação push pra todos de uma vez.

## `telegramLinks/{chatId}`

```js
{
  uid: "firebase_uid_do_usuario",
  linkedAt: Timestamp
}
```

Coleção puramente técnica. Quando chega uma mensagem no webhook do bot, a Cloud Function faz `telegramLinks.doc(chatId).get()` pra achar o `uid` em uma leitura só, e a partir daí escreve em `users/{uid}/tasks`.

## `linkCodes/{code}`

```js
{
  uid: "firebase_uid_do_usuario",
  createdAt: Timestamp,
  expiresAt: Timestamp   // ex: 10 minutos de validade
}
```

Usado só durante o fluxo de vinculação: o app gera um código (ex: `A3F9`), salva aqui, o usuário manda `/start A3F9` no bot, a Function lê esse documento, confirma que não expirou, cria o registro em `telegramLinks` e apaga o `linkCode` (uso único).

---

## Índices compostos necessários

O Firestore exige índice composto pra queries com múltiplos filtros/ordenação. Você vai precisar destes (o próprio console do Firebase sugere e cria automaticamente na primeira vez que a query falhar, mas já deixo mapeado):

| Coleção | Campos do índice | Usado em |
|---|---|---|
| `tasks` | `status` (Asc) + `dueAt` (Asc) | Dashboard "Esperando", Hoje, Próximos dias |
| `tasks` | `groupId` (Asc) + `status` (Asc) | Página de Grupos (progresso %) |
| `tasks` | `status` (Asc) + `createdAt` (Desc) | Revisão Semanal (criadas/concluídas na semana) |

---

## Security Rules

O esqueleto simples que estava aqui foi substituído por uma versão completa, com validação de campos (enums de `status`/`priority`/`reminder`, formato de cor hex nos grupos, etc.) — está no arquivo separado **`firestore.rules`**, com testes em **`firestore.rules.test.js`**.

Pontos que valem destaque:
- Toda escrita em `tasks` e `groups` passa por uma função de validação — não é só "quem pode escrever", é também "o formato dos dados é válido"
- **Exclusão de grupo é bloqueada para o client** — precisa passar por uma Cloud Function Callable (`deleteGroup`, pendente de implementação) que faz a query de verdade
- `linkCodes`: o client só pode **criar** um código pra si mesmo (com expiração de no máximo 30 min); ler/editar/apagar é só via Cloud Function
- `telegramLinks`: acesso zero pelo client — existe só pra Cloud Function resolver `chatId → uid`

⚠️ Não consegui testar essas regras contra o emulador real do Firestore neste ambiente (sem acesso a `firebase.google.com`) — rode `firestore.rules.test.js` localmente antes do primeiro deploy.
