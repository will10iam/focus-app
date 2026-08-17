'use client';

import { useEffect } from 'react';
import { onMessage } from 'firebase/messaging';
import { getMessagingInstance } from '@/lib/firebase';

/**
 * O Service Worker (firebase-messaging-sw.js) só recebe push com o app em
 * SEGUNDO PLANO ou fechado. Com a aba aberta e em foco, é este listener
 * que trata a mensagem — sem ele, pushes chegando enquanto o usuário está
 * usando o app simplesmente não apareceriam.
 */
export function useForegroundMessages() {
  useEffect(() => {
    let unsubscribe;

    (async () => {
      const messaging = await getMessagingInstance();
      if (!messaging) return;

      unsubscribe = onMessage(messaging, (payload) => {
        const { title, body } = payload.notification || {};
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(title || 'Foco', { body: body || '', icon: '/icons/icon-192.png' });
        }
      });
    })();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);
}
