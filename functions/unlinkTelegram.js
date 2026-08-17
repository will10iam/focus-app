/**
 * unlinkTelegram.js
 * ---------------------------------------------------------------------------
 * Cloud Function Callable que desfaz a vinculação do Telegram. Existe pelo
 * mesmo motivo que o deleteGroup.js: o client não tem permissão de tocar em
 * `telegramLinks/{chatId}` (só Cloud Functions, via Admin SDK), então
 * "desvincular direito" — limpando os dois lados do mapeamento — só pode
 * acontecer aqui.
 *
 * Sem essa function, o botão "Desvincular" no app só conseguia mudar
 * `users/{uid}.telegram.linked` pra false, deixando o documento em
 * `telegramLinks/{chatId}` órfão — e o bot continuaria aceitando mensagens
 * daquele chat como se ainda pertencessem a esse usuário.
 * ---------------------------------------------------------------------------
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

if (getApps().length === 0) initializeApp();
const db = getFirestore();

const unlinkTelegram = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Você precisa estar logado.');
  }
  await unlinkTelegramLogic({ db, uid: request.auth.uid });
  return { success: true };
});

/**
 * Lógica principal, separada da function em si só pra dar pra testar sem
 * precisar subir o Callable inteiro (ver unlinkTelegram.test.js).
 */
async function unlinkTelegramLogic({ db, uid }) {
  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();

  const chatId = userSnap.exists && userSnap.data().telegram ? userSnap.data().telegram.chatId : null;

  // limpa o mapa reverso, se existir — sem isso, o webhook continuaria
  // aceitando mensagens desse chat como se fossem desse usuário
  if (chatId) {
    await db.collection('telegramLinks').doc(chatId).delete();
  }

  await userRef.set(
    {
      telegram: {
        linked: false,
        chatId: null,
        remindersEnabled: false,
        dailySummaryEnabled: false,
      },
    },
    { merge: true }
  );
}

module.exports = { unlinkTelegram, unlinkTelegramLogic };
