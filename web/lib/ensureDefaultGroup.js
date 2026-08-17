import { collection, addDoc, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Mesma regra do ensureUserHasGroup() em functions/telegramWebhook.js —
 * como excluir o último grupo é permitido (decisão do produto), o usuário
 * pode chegar em qualquer fluxo de criação de tarefa com zero grupos. Essa
 * função recria o "Geral" na hora, se precisar, e devolve o id do grupo
 * que deve ser usado.
 */
export async function ensureDefaultGroup(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'groups'));
  if (!snap.empty) {
    return snap.docs[0].id;
  }
  const ref = await addDoc(collection(db, 'users', uid, 'groups'), {
    name: 'Geral',
    icon: '🌱',
    color: '#3F7A56',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}
