'use client';

import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from './useAuth';

/**
 * @param {object} filters
 * @param {string}   [filters.groupId]
 * @param {string[]} [filters.statusIn]     ex: ['pendente','andamento']
 * @param {Date}     [filters.dueFrom]
 * @param {Date}     [filters.dueTo]
 * @param {string}   [filters.orderByField] default 'dueAt'
 *
 * Nota: memoize dueFrom/dueTo no componente que chama esse hook (useMemo),
 * senão passar `new Date()` direto no JSX recria o objeto a cada render e
 * reabre a subscription do Firestore sem necessidade.
 */
export function useTasks({ groupId, statusIn, dueFrom, dueTo, orderByField = 'dueAt' } = {}) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setTasks([]);
      setLoading(false);
      return;
    }

    const constraints = [];
    if (groupId) constraints.push(where('groupId', '==', groupId));
    if (statusIn && statusIn.length > 0) constraints.push(where('status', 'in', statusIn));
    if (dueFrom) constraints.push(where('dueAt', '>=', dueFrom));
    if (dueTo) constraints.push(where('dueAt', '<=', dueTo));
    constraints.push(orderBy(orderByField));

    const q = query(collection(db, 'users', user.uid, 'tasks'), ...constraints);

    // includeMetadataChanges: true -> permite mostrar o indicador de
    // "ainda sincronizando" (hasPendingWrites) descrito em pwa-offline.md
    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setTasks(
          snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
            _hasPendingWrites: d.metadata.hasPendingWrites,
          }))
        );
        setLoading(false);
      },
      (err) => {
        console.error('useTasks erro:', err);
        setLoading(false);
      }
    );

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, groupId, JSON.stringify(statusIn), dueFrom, dueTo, orderByField]);

  return { tasks, loading };
}
