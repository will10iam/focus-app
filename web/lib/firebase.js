import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// evita inicializar duas vezes no hot-reload do dev
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

// persistentLocalCache = a peça central do pwa-offline.md: guarda as
// queries no IndexedDB e permite ESCRITA offline (fila local, sincroniza
// sozinha quando a conexão volta) — ver docs/pwa-offline.md pro raciocínio
// completo por trás dessa escolha.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export default app;

// Messaging (FCM) só existe no navegador, e nem todo navegador suporta —
// por isso é uma função async em vez de uma instância exportada direto
// (diferente de auth/db, que não têm essa restrição). isSupported() do
// próprio SDK checa isso (ex: Safari por muito tempo não suportava).
let messagingInstance = null;
export async function getMessagingInstance() {
  if (typeof window === 'undefined') return null;
  if (messagingInstance) return messagingInstance;
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;
  const { getMessaging } = await import('firebase/messaging');
  messagingInstance = getMessaging(app);
  return messagingInstance;
}
