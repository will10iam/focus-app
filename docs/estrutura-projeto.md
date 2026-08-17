# Estrutura do projeto

## Visão geral do repositório

O repositório inteiro (o que também vai virar o zip final) fica organizado assim — o app Next.js mora numa pasta própria (`web/`), separado do backend (`functions/`), porque são dois deployables diferentes no Firebase (Hosting vs Cloud Functions), mesmo convivendo no mesmo repositório:

```
foco-app/
├── firebase.json              ← configuração que liga Hosting + Functions + Firestore
├── .firebaserc                ← qual projeto Firebase isso aponta
├── firestore/
│   ├── firestore.rules
│   └── firestore.rules.test.js
├── functions/                 ← já construído
│   ├── index.js
│   ├── parser.js
│   ├── reminders.js
│   ├── telegramWebhook.js
│   ├── cronNotifications.js
│   ├── deleteGroup.js
│   └── package.json
├── docs/                      ← já construído
│   ├── modelo-dados-firestore.md
│   └── pwa-offline.md
└── web/                       ← AINDA NÃO EXISTE — é o app em si
    ├── app/
    ├── components/
    ├── hooks/
    ├── lib/
    ├── public/
    ├── next.config.js
    ├── package.json
    └── .env.local.example
```

`npm run dev` roda dentro de `web/`. É lá que você vai abrir no VS Code pra trabalhar no dia a dia.

---

## Rotas (dentro de `web/app/`)

Next.js App Router usa pastas como rotas. Duas "áreas" (route groups, entre parênteses — não aparecem na URL) separam o que precisa de login do que não precisa:

```
app/
├── layout.js                       ← layout raiz: fontes, AuthProvider, ThemeProvider
├── globals.css                     ← Tailwind + variáveis de cor (claro/escuro)
├── manifest.js                     ← gera o manifest.webmanifest automaticamente
│
├── (auth)/                         ← rotas públicas, SEM sidebar
│   ├── login/page.js               → /login
│   ├── cadastro/page.js            → /cadastro
│   ├── recuperar-senha/page.js     → /recuperar-senha
│   └── verificar-email/page.js     → /verificar-email
│
├── onboarding/page.js              → /onboarding  (logado, mas sem sidebar — é o wizard)
│
└── (app)/                          ← rotas protegidas, COM sidebar
    ├── layout.js                   ← monta <Sidebar/> + <OfflineBanner/> + guarda de autenticação
    ├── inicio/page.js              → /inicio       (dashboard)
    ├── hoje/page.js                → /hoje
    ├── proximos-dias/page.js       → /proximos-dias
    ├── tarefas/page.js             → /tarefas
    ├── grupos/page.js              → /grupos
    ├── revisao-semanal/page.js     → /revisao-semanal
    └── configuracoes/page.js       → /configuracoes  (abas via estado, não sub-rotas — igual ao wireframe)
```

### Tabela de mapeamento: wireframe → rota → onde a lógica de proteção entra

| Wireframe (HTML) | Rota real | Precisa de login? | Precisa de e-mail verificado? |
|---|---|---|---|
| `wireframe-auth-login.html` | `/login` | Não | — |
| `wireframe-auth-cadastro.html` | `/cadastro` | Não | — |
| `wireframe-auth-recuperar-senha.html` | `/recuperar-senha` | Não | — |
| `wireframe-auth-verificar-email.html` | `/verificar-email` | Sim | Não (é essa a tela que resolve isso) |
| `wireframe-onboarding.html` | `/onboarding` | Sim | Sim |
| `wireframe-inicio-preto-vermelho.html` | `/inicio` | Sim | Sim |
| `wireframe-hoje.html` | `/hoje` | Sim | Sim |
| `wireframe-proximos-dias.html` | `/proximos-dias` | Sim | Sim |
| `wireframe-tarefas.html` | `/tarefas` | Sim | Sim |
| `wireframe-grupos.html` | `/grupos` | Sim | Sim |
| `wireframe-revisao-semanal.html` | `/revisao-semanal` | Sim | Sim |
| `wireframe-configuracoes.html` | `/configuracoes` | Sim | Sim |
| `wireframe-nova-tarefa.html` | não é rota — é um modal (`<TaskFormModal/>`) aberto em cima de qualquer tela do grupo `(app)` | Sim | Sim |

### Como a proteção de rota funciona (decisão de arquitetura)

Não vamos usar `middleware.js` do Next.js pra isso — o Firebase Auth mantém o estado de login **no cliente** (localStorage/IndexedDB), e o `middleware.js` roda no Edge, sem acesso fácil a isso sem montar um esquema de cookie de sessão à parte (complexidade real, ganho pequeno pro tamanho do MVP).

Em vez disso: `app/(app)/layout.js` é um Client Component que:
1. Usa o hook `useAuth()` pra saber se tem usuário logado
2. Se não tem → redireciona pra `/login`
3. Se tem, mas e-mail não verificado → redireciona pra `/verificar-email`
4. Se verificado, mas nunca terminou o onboarding → redireciona pra `/onboarding`
5. Só depois disso renderiza a sidebar + a página pedida

Isso é mais simples de implementar e testar, ao custo de um "flash" muito breve de tela em branco/loading antes do redirecionamento (aceitável pro MVP; dá pra evoluir pra middleware com cookie de sessão depois se isso incomodar).

---

## `components/` — mapeamento wireframe → componente

```
components/
├── layout/
│   ├── Sidebar.jsx              ← igual em todas as telas de (app)
│   ├── ThemeToggle.jsx          ← o botão 🌙/☀️ usado em TODOS os wireframes
│   └── OfflineBanner.jsx
│
├── auth/
│   └── AuthCard.jsx             ← o cartão branco centralizado, reusado em login/cadastro/recuperar-senha
│
├── onboarding/
│   └── OnboardingWizard.jsx     ← os 4 passos + progress track
│
├── tasks/
│   ├── TaskItem.jsx             ← a linha de tarefa (usada em Hoje, Próximos dias, Tarefas)
│   ├── TaskList.jsx             ← lista + estado vazio
│   ├── QuickAddInput.jsx        ← "+ Adicionar tarefa..." (chama parser.js)
│   ├── TaskFormModal.jsx        ← o formulário completo (wireframe-nova-tarefa.html)
│   ├── PriorityBadge.jsx
│   ├── StatusBadge.jsx
│   └── FilterChips.jsx          ← os chips de Todas/Trabalho/Pessoal/Pendentes...
│
├── dashboard/                   ← só usados em /inicio
│   ├── MetricCard.jsx
│   ├── DayProgressRail.jsx
│   ├── StatusDistribution.jsx
│   ├── InProgressKanban.jsx
│   ├── WaitingList.jsx
│   ├── GroupsProgressCard.jsx
│   └── TelegramPendingCard.jsx
│
├── groups/
│   ├── GroupCard.jsx
│   └── GroupFormModal.jsx       ← modal de criar/editar (ícone + cor)
│
├── review/
│   └── ReviewWizard.jsx         ← os 4 passos da revisão semanal
│
└── settings/
    ├── SettingsNav.jsx          ← a coluna de abas à esquerda
    ├── AccountTab.jsx
    ├── PreferencesTab.jsx
    ├── NotificationsTab.jsx
    └── TelegramTab.jsx
```

---

## `hooks/`

```
hooks/
├── useAuth.js            ← estado do Firebase Auth (user, loading, emailVerified)
├── useOnlineStatus.js    ← já documentado em pwa-offline.md
├── useTheme.js           ← claro/escuro, persistido em localStorage (não é o mesmo caso dos
│                            wireframes/artifacts — esse é um app de verdade rodando no seu
│                            próprio domínio, localStorage funciona normalmente aqui)
├── useUserDoc.js         ← lê users/{uid} em tempo real (preferences, telegram, notifications)
├── useGroups.js          ← lê users/{uid}/groups em tempo real
└── useTasks.js           ← lê users/{uid}/tasks com filtros (hoje, próximos dias, por grupo...)
```

## `lib/`

```
lib/
├── firebase.js           ← inicializa app, auth, db (com persistentLocalCache), messaging
├── parser.js             ← CÓPIA de functions/parser.js — ver nota abaixo
├── reminders.js          ← CÓPIA de functions/reminders.js — mesma nota
└── firestoreRefs.js      ← helpers tipo tasksRef(uid), groupsRef(uid), evita repetir o
                             caminho da coleção em todo componente
```

⚠️ **Sobre `parser.js` e `reminders.js` estarem duplicados** (uma cópia em `functions/`, outra em `web/lib/`): é porque são dois projetos deployados separadamente (Cloud Functions roda em Node no servidor, o Next.js roda no navegador) e não configuramos um monorepo com pacote compartilhado. Pra um MVP isso é uma escolha razoável — o custo é lembrar de copiar o arquivo pros dois lugares se um dia precisar corrigir um bug no parser. Se isso incomodar no futuro, dá pra resolver com um workspace npm (`packages/shared/`) importado pelos dois lados — mas é complexidade que não compensa agora.

---

## Variáveis de ambiente (`.env.local.example`)

```bash
# Config do Firebase (Web App) — pega em Configurações do Projeto > Geral > Seus apps, no Console do Firebase
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# Chave pública do FCM (Cloud Messaging > Certificados push da Web) — pra notificação push funcionar
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
```

Prefixo `NEXT_PUBLIC_` é obrigatório no Next.js pra uma variável ficar disponível no navegador (sem isso, só existe no lado servidor). Isso é seguro pra fazer com config do Firebase — essas chaves são públicas por natureza (protegidas pelas Security Rules, não por sigilo).

**Os secrets do Telegram** (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`) **não** entram aqui — eles são configurados só do lado das Cloud Functions, via `firebase functions:secrets:set`, e nunca chegam perto do código do navegador.

---

## Ordem sugerida pra quando formos codar

1. `web/` scaffold (Next.js + Tailwind + `next-pwa`) + `lib/firebase.js`
2. `(auth)/*` + `useAuth` — pra ter login funcionando antes de tudo
3. `onboarding/` + criação automática do grupo "Geral"
4. `(app)/layout.js` (sidebar + guarda de rota) + `useTasks`/`useGroups`
5. `/inicio`, `/hoje`, `/proximos-dias`, `/tarefas` (são as que mais reaproveitam `TaskItem`)
6. `/grupos` + modal
7. `TaskFormModal` (formulário completo)
8. `/revisao-semanal`
9. `/configuracoes`
10. PWA (manifest + ícones + `next-pwa`) por último, já que depende do app inteiro existir
