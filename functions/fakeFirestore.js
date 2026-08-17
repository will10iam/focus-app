/**
 * fakeFirestore.js
 * ---------------------------------------------------------------------------
 * Um Firestore FALSO, em memória, cobrindo só os métodos que nosso código
 * realmente usa (doc/collection/where/limit/get/delete). NÃO substitui os
 * testes de verdade contra o emulador (esse mock não aplica Security Rules,
 * por exemplo) — serve só pra validar a LÓGICA DE NEGÓCIO em JS puro, sem
 * precisar de rede nem do Java que o emulador do Firestore exige.
 * ---------------------------------------------------------------------------
 */

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (isPlainObject(source[key]) && isPlainObject(result[key])) {
      result[key] = deepMerge(result[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

function createFakeFirestore(seedData = {}) {
  // seedData: { "users/uid1/groups/g1": {...}, "users/uid1/tasks/t1": {...} }
  const store = new Map(Object.entries(seedData));

  function doc(path) {
    return {
      path,
      async get() {
        const data = store.get(path);
        return { exists: store.has(path), data: () => data, id: path.split('/').pop() };
      },
      async set(data, options) {
        if (options && options.merge) {
          const existing = store.get(path) || {};
          store.set(path, deepMerge(existing, data));
        } else {
          store.set(path, data);
        }
      },
      async delete() {
        store.delete(path);
      },
      collection(sub) {
        return collection(`${path}/${sub}`);
      },
    };
  }

  function collection(path) {
    return {
      doc(id) {
        return doc(`${path}/${id}`);
      },
      where(field, op, value) {
        // só implementa '==' porque é o único operador que usamos aqui
        const matches = [...store.entries()]
          .filter(([k]) => k.startsWith(path + '/'))
          .filter(([, v]) => v[field] === value);
        return {
          limit(n) {
            const limited = matches.slice(0, n);
            return {
              async get() {
                return {
                  empty: limited.length === 0,
                  docs: limited.map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })),
                };
              },
            };
          },
        };
      },
      async get() {
        const all = [...store.entries()].filter(([k]) => k.startsWith(path + '/'));
        return { docs: all.map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) };
      },
    };
  }

  return {
    collection,
    _dump: () => Object.fromEntries(store), // só pra debug nos testes
  };
}

module.exports = { createFakeFirestore };
