/**
 * generate-sw.js
 * ---------------------------------------------------------------------------
 * Gera public/firebase-messaging-sw.js a partir do .env.local.
 *
 * Por quê isso é um script, e não um arquivo estático comum: um Service
 * Worker é um arquivo servido diretamente da pasta public/, fora do
 * pipeline de build do Next.js — ele não tem acesso a `process.env` em
 * tempo de execução no navegador. A alternativa seria hardcodar a config
 * do Firebase direto no arquivo, mas aí você teria as credenciais
 * duplicadas em dois lugares (o .env.local E o service worker), com risco
 * real de ficarem dessincronizadas. Gerando o arquivo neste script (rodado
 * automaticamente antes de "npm run dev" e "npm run build", via
 * "predev"/"prebuild" no package.json), a config do Firebase fica com uma
 * única fonte de verdade.
 *
 * As chaves aqui (apiKey, authDomain etc.) são seguras pra expor — são
 * protegidas pelas Security Rules do Firestore, não por sigilo.
 * ---------------------------------------------------------------------------
 */

require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const path = require('path');

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const missing = Object.entries(config)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length > 0) {
  console.warn('[generate-sw] Variáveis ausentes no .env.local:', missing.join(', '));
  console.warn('[generate-sw] O service worker vai ser gerado mesmo assim, mas push não vai funcionar até essas variáveis existirem.');
}

const swContent = `// GERADO AUTOMATICAMENTE por scripts/generate-sw.js — não edite na mão.
// Pra atualizar, mude o .env.local e rode "npm run dev" ou "npm run build" de novo.

importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.17.1/firebase-messaging-compat.js');

firebase.initializeApp(${JSON.stringify(config, null, 2)});

const messaging = firebase.messaging();

// dispara quando chega push com o app/aba EM SEGUNDO PLANO ou fechado.
// Com o app em primeiro plano, quem trata a mensagem é o listener
// onMessage() no próprio app (ver hooks/useForegroundMessages.js).
messaging.onBackgroundMessage((payload) => {
  const { title, body } = payload.notification || {};
  self.registration.showNotification(title || 'Foco', {
    body: body || '',
    icon: '/icons/icon-192.png',
  });
});
`;

const outPath = path.join(__dirname, '..', 'public', 'firebase-messaging-sw.js');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, swContent);
console.log('[generate-sw] public/firebase-messaging-sw.js gerado.');
