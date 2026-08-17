/**
 * sendTestNotification.js
 * ---------------------------------------------------------------------------
 * Cloud Function Callable acionada pelo botão "Enviar notificação de teste"
 * em Configurações → Notificações. Existe pra fechar o loop de ponta a
 * ponta do sistema de push: sem ela, não havia como o usuário confirmar
 * que o token foi registrado corretamente e que o envio de verdade
 * funciona, mesmo com o resto da infraestrutura (cronNotifications.js)
 * pronta.
 * ---------------------------------------------------------------------------
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

if (getApps().length === 0) initializeApp();
const db = getFirestore();
const messaging = getMessaging();

const sendTestNotification = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Você precisa estar logado.');
  }
  return sendTestNotificationLogic({ db, messaging, uid: request.auth.uid });
});

/**
 * Lógica principal, separada da function em si só pra dar pra testar sem
 * precisar subir o Callable inteiro (ver sendTestNotification.test.js).
 */
async function sendTestNotificationLogic({ db, messaging, uid }) {
  const tokensSnap = await db.collection('users').doc(uid).collection('fcmTokens').get();
  const tokens = tokensSnap.docs.map((d) => d.data().token);

  if (tokens.length === 0) {
    throw new HttpsError(
      'failed-precondition',
      'Nenhum dispositivo com notificações ativadas ainda. Ative o toggle acima primeiro.'
    );
  }

  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: {
      title: 'Foco',
      body: 'Notificação de teste — se você viu isso, está funcionando! 🎉',
    },
  });

  return { success: true, sent: response.successCount, failed: response.failureCount };
}

module.exports = { sendTestNotification, sendTestNotificationLogic };
