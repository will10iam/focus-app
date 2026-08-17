/**
 * deleteGroup.js
 * ---------------------------------------------------------------------------
 * Cloud Function Callable (chamada pelo app via `httpsCallable`, não é uma
 * rota HTTP solta como o webhook do Telegram).
 *
 * Existe porque a regra de negócio "não pode excluir grupo com tarefas
 * vinculadas" precisa de uma QUERY (existe alguma tarefa com esse groupId?),
 * e Security Rules não fazem query — só leem documento por documento. Por
 * isso o Firestore Rules bloqueia `delete` direto no client (ver
 * firestore.rules) e essa é a única porta de saída possível.
 *
 * Regras aplicadas aqui:
 *   1. Usuário precisa estar autenticado
 *   2. O grupo precisa existir E pertencer ao usuário que está chamando
 *   3. Se existir QUALQUER tarefa com groupId == esse grupo → bloqueia
 *   4. Excluir o ÚLTIMO grupo que resta é PERMITIDO (decisão do produto:
 *      se o usuário ficar sem nenhum grupo, o próximo lugar que criar uma
 *      tarefa recria o "Geral" automaticamente — ver ensureDefaultGroup()
 *      em telegramWebhook.js, e o equivalente que o app em si vai precisar
 *      ter no fluxo de criação de tarefa via formulário)
 * ---------------------------------------------------------------------------
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

if (getApps().length === 0) initializeApp();
const db = getFirestore();

const deleteGroup = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Você precisa estar logado.');
  }

  const uid = request.auth.uid;
  const groupId = request.data && request.data.groupId;

  if (!groupId || typeof groupId !== 'string') {
    throw new HttpsError('invalid-argument', 'groupId é obrigatório.');
  }

  await deleteGroupLogic({ db, uid, groupId });
  return { success: true };
});

/**
 * Lógica principal, separada da function em si só pra dar pra testar sem
 * precisar subir o Callable inteiro (ver deleteGroup.test.js).
 */
async function deleteGroupLogic({ db, uid, groupId }) {
  const groupRef = db.collection('users').doc(uid).collection('groups').doc(groupId);
  const groupSnap = await groupRef.get();

  if (!groupSnap.exists) {
    throw new HttpsError('not-found', 'Esse grupo não existe (ou não é seu).');
  }

  const tasksWithGroup = await db
    .collection('users')
    .doc(uid)
    .collection('tasks')
    .where('groupId', '==', groupId)
    .limit(1) // só precisamos saber SE existe, não quantas — 1 já resolve
    .get();

  if (!tasksWithGroup.empty) {
    throw new HttpsError(
      'failed-precondition',
      'Existem tarefas nesse grupo. Mova ou exclua essas tarefas antes de apagar o grupo.'
    );
  }

  await groupRef.delete();
}

module.exports = { deleteGroup, deleteGroupLogic };
