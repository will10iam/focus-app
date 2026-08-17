# Foco — app de produtividade

MVP completo: app Next.js funcional (autenticação, tarefas, grupos, revisão
semanal, configurações), backend em Cloud Functions (parser de texto,
webhook do Telegram, lembretes, exclusão de grupo, desvinculação do
Telegram), Security Rules do Firestore, e os wireframes que documentam o
processo de design.

## 📁 Estrutura

```
foco-app/
├── firebase.json          ← liga Hosting (estático) + Functions + Firestore Rules
├── .firebaserc             ← qual projeto Firebase isso aponta (edite antes de usar)
├── web/                     ← O APP — abra esta pasta no VS Code
│   ├── app/                 ← rotas (Next.js App Router)
│   ├── components/
│   ├── hooks/
│   ├── contexts/
│   ├── lib/
│   ├── public/
│   ├── next.config.js
│   ├── package.json
│   └── .env.local.example   ← copie pra .env.local e preencha
├── functions/                ← Cloud Functions (Node.js)
│   ├── index.js
│   ├── parser.js
│   ├── reminders.js
│   ├── telegramWebhook.js
│   ├── cronNotifications.js
│   ├── deleteGroup.js
│   ├── deleteGroup.test.js
│   ├── unlinkTelegram.js
│   ├── unlinkTelegram.test.js
│   ├── fakeFirestore.js      ← usado só pelos testes acima
│   └── package.json
├── firestore/
│   ├── firestore.rules
│   └── firestore.rules.test.js
├── docs/
│   ├── modelo-dados-firestore.md
│   ├── pwa-offline.md
│   └── estrutura-projeto.md
└── wireframes/                ← HTML estático — só histórico do processo de design
```

## 🚀 Rodando localmente (o que você pediu: abrir no VS Code, `npm run dev`, testar)

### 1. Crie um projeto no Firebase

Se ainda não tem um: [console.firebase.google.com](https://console.firebase.google.com) → Criar projeto.
Dentro dele, ative:
- **Authentication** → método E-mail/senha, e método Google
- **Firestore Database** → criar banco (modo produção, qualquer região)
- **Cloud Messaging** (opcional, só se quiser testar push) → gere um par de chaves VAPID

### 2. Configure as credenciais

Em **Configurações do projeto → Geral → Seus apps**, crie um app Web e copie as
credenciais. Depois:

```bash
cd web
cp .env.local.example .env.local
```

Preencha o `.env.local` com os valores copiados.

### 3. Instale e rode

```bash
cd web
npm install
npm run dev
```

Abre em `http://localhost:3000` — você vai cair no fluxo de login/cadastro
de verdade, contra o Firebase que você configurou.

### 4. Configure as Cloud Functions (pra Telegram e lembretes funcionarem)

```bash
npm install -g firebase-tools
firebase login
firebase use --add   # escolhe o projeto que você criou, isso atualiza o .firebaserc

cd functions
npm install

firebase functions:secrets:set TELEGRAM_BOT_TOKEN
firebase functions:secrets:set TELEGRAM_WEBHOOK_SECRET
```

O `TELEGRAM_BOT_TOKEN` vem do [@BotFather](https://t.me/BotFather) no Telegram
(`/newbot`). O `TELEGRAM_WEBHOOK_SECRET` é uma string aleatória que você
mesmo inventa (ex: `openssl rand -hex 24`).

> A chave VAPID do FCM (`NEXT_PUBLIC_FIREBASE_VAPID_KEY` no `.env.local`)
> **não** é um secret de Cloud Function — ela é gerada em Firebase Console →
> Project Settings → Cloud Messaging → "Web configuration" → "Generate key
> pair", e é uma variável pública mesmo (por isso o prefixo `NEXT_PUBLIC_`).

## ☁️ Deploy

```bash
# 1. Gera os arquivos estáticos do app
cd web
npm run build          # gera web/out/

# 2. Deploy de tudo (a partir da raiz do projeto)
cd ..
firebase deploy
```

Isso publica o Hosting (os arquivos estáticos de `web/out/`), as Cloud
Functions, e as Security Rules do Firestore, tudo de uma vez.

Depois do primeiro deploy das functions, registre o webhook do Telegram
(troque `<TOKEN>`, `<URL_DA_FUNCTION>` e `<SECRET>` pelos valores reais —
a URL da function aparece no terminal depois do deploy):

```bash
curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=<URL_DA_FUNCTION>&secret_token=<SECRET>"
```

### Por que export estático, e não SSR?

O app inteiro roda no navegador — autenticação e dados via Firebase Client
SDK, sem rotas de API nem Server Actions. Isso significa que o Next.js pode
gerar HTML/JS estático de verdade (`output: 'export'` no `next.config.js`),
sem precisar de uma Cloud Function rodando o Next.js como servidor. Mais
simples de hospedar, mais barato de rodar, e mais rápido de servir.

## 🧪 O que foi testado de verdade, e o que não foi

Construí isso rodando `npm run build` e `npm run dev` de verdade a cada
etapa (não só escrevendo código e torcendo) — mas meu ambiente de
desenvolvimento não tem acesso a `firebase.google.com`/`storage.googleapis.com`,
então **não consegui rodar o Firebase Emulator** pra testar a lógica de
Firestore/Auth/Functions contra um banco de dados de verdade. Validei:

- ✅ Todas as 16 rotas compilam e o build de produção sai limpo
- ✅ O servidor de dev responde `200` em todas as rotas
- ✅ A lógica pura das Cloud Functions (`parser.js`, `deleteGroup.js`,
  `unlinkTelegram.js`) — testada com Node puro e um Firestore falso em
  memória (`fakeFirestore.js`)
- ❌ Fluxo de ponta a ponta contra Firebase de verdade (criar conta, criar
  tarefa, receber mensagem no Telegram) — isso só vai ser validado quando
  você rodar com suas próprias credenciais

Rode `firestore/firestore.rules.test.js` localmente (`firebase emulators:start`)
antes de confiar nas Security Rules em produção — instruções no topo do
próprio arquivo.

## Pendências conhecidas (deixadas de propósito fora do MVP)

- Troca de e-mail (exige reautenticação recente — fora de escopo por ora;
  troca de senha funciona via link por e-mail)
- Ícones do PWA (192px, 512px, maskable) — só a referência de como gerá-los
  está documentada em `docs/pwa-offline.md`

## Sistema de notificações

Dois canais, os dois de ponta a ponta:

- **Telegram** — lembretes e resumo diário via `cronNotifications.js`
- **Push do navegador (FCM)** — o Service Worker é **gerado automaticamente**
  a partir do seu `.env.local` (`scripts/generate-sw.js`, roda sozinho antes
  de `npm run dev`/`npm run build`). O toggle em Configurações → Notificações
  pede permissão de verdade, registra o token do dispositivo, e o botão
  "Enviar notificação de teste" chama a Cloud Function `sendTestNotification`
  pra você confirmar que está tudo funcionando.
