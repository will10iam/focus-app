'use client';

import { getToken, deleteToken } from 'firebase/messaging';
import { collection, addDoc, deleteDoc, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { db, getMessagingInstance } from './firebase';

/**
 * Pede permissão de notificação, registra o service worker do FCM, gera o
 * token do dispositivo e salva em users/{uid}/fcmTokens.
 * @throws {Error} com mensagem em português, pronta pra mostrar na UI
 */
export async function enablePushNotifications(uid) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    throw new Error('Seu navegador não suporta notificações push.');
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    throw new Error('Notificações push não são suportadas neste navegador.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permissão de notificação negada.');
  }

  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');

  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  if (!token) {
    throw new Error('Não foi possível gerar o token de notificação.');
  }

  // evita duplicar o mesmo token (ex: usuário clica no toggle mais de uma
  // vez, ou o browser reusa o token entre sessões)
  const tokensRef = collection(db, 'users', uid, 'fcmTokens');
  const existing = await getDocs(query(tokensRef, where('token', '==', token)));
  if (existing.empty) {
    await addDoc(tokensRef, { token, platform: 'web', createdAt: serverTimestamp() });
  }

  return token;
}

/**
 * Remove o token DESTE dispositivo (não mexe em tokens de outros
 * dispositivos/abas do mesmo usuário).
 */
export async function disablePushNotifications(uid) {
  const messaging = await getMessagingInstance();
  if (!messaging) return;

  try {
    const registration = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
    if (!registration) return;

    const token = await getToken(messaging, {
      vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    }).catch(() => null);

    if (token) {
      const tokensRef = collection(db, 'users', uid, 'fcmTokens');
      const existing = await getDocs(query(tokensRef, where('token', '==', token)));
      await Promise.all(existing.docs.map((d) => deleteDoc(d.ref)));
      await deleteToken(messaging).catch(() => {});
    }
  } catch (err) {
    console.error('Erro ao desativar notificações push:', err);
  }
}
