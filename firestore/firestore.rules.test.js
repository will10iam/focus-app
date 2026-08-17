/**
 * firestore.rules.test.js
 * ---------------------------------------------------------------------------
 * ⚠️ Não executado neste ambiente (sem acesso ao emulador — ver aviso no
 * topo de firestore.rules). Rode localmente:
 *
 *   npm install --save-dev @firebase/rules-unit-testing mocha
 *   firebase emulators:start --only firestore
 *   npx mocha firestore.rules.test.js --timeout 10000
 *
 * Cobre os casos que mais importam: isolamento entre usuários, validação
 * de campos, e o bloqueio de exclusão direta de grupo.
 * ---------------------------------------------------------------------------
 */

const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const fs = require('fs');

let testEnv;

const ALICE = 'alice-uid';
const BOB = 'bob-uid';

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'foco-app-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

afterEach(async () => {
  await testEnv.clearFirestore();
});

function asAlice() {
  return testEnv.authenticatedContext(ALICE).firestore();
}
function asBob() {
  return testEnv.authenticatedContext(BOB).firestore();
}
function asAnon() {
  return testEnv.unauthenticatedContext().firestore();
}

const validTask = {
  title: 'Pagar boleto',
  description: '',
  groupId: 'g1',
  priority: 'media',
  status: 'pendente',
  dueAt: null,
  reminder: 'on_time',
  remindAt: null,
  remindedAt: null,
  subtasks: [],
  recurrence: { type: 'none' },
  source: 'app_form',
  originMessage: '',
};

const validGroup = {
  name: 'Trabalho',
  icon: '💼',
  color: '#1F4A3D',
};

describe('users/{uid}', () => {
  it('dono consegue ler o próprio doc', async () => {
    const db = asAlice();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`users/${ALICE}`).set({ name: 'Alice', email: 'a@x.com' });
    });
    await assertSucceeds(db.doc(`users/${ALICE}`).get());
  });

  it('outro usuário NÃO consegue ler o doc de alguém', async () => {
    const bobDb = asBob();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`users/${ALICE}`).set({ name: 'Alice', email: 'a@x.com' });
    });
    await assertFails(bobDb.doc(`users/${ALICE}`).get());
  });

  it('usuário anônimo não lê nada', async () => {
    const anonDb = asAnon();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`users/${ALICE}`).set({ name: 'Alice', email: 'a@x.com' });
    });
    await assertFails(anonDb.doc(`users/${ALICE}`).get());
  });
});

describe('users/{uid}/tasks/{taskId}', () => {
  it('dono cria uma tarefa válida', async () => {
    const db = asAlice();
    await assertSucceeds(db.doc(`users/${ALICE}/tasks/t1`).set(validTask));
  });

  it('rejeita status fora do enum', async () => {
    const db = asAlice();
    await assertFails(
      db.doc(`users/${ALICE}/tasks/t2`).set({ ...validTask, status: 'foobar' })
    );
  });

  it('rejeita priority fora do enum', async () => {
    const db = asAlice();
    await assertFails(
      db.doc(`users/${ALICE}/tasks/t3`).set({ ...validTask, priority: 'super-urgente' })
    );
  });

  it('rejeita tarefa sem groupId', async () => {
    const db = asAlice();
    const { groupId, ...withoutGroup } = validTask;
    await assertFails(db.doc(`users/${ALICE}/tasks/t4`).set(withoutGroup));
  });

  it('Bob NÃO consegue criar tarefa na conta da Alice', async () => {
    const bobDb = asBob();
    await assertFails(bobDb.doc(`users/${ALICE}/tasks/t5`).set(validTask));
  });
});

describe('users/{uid}/groups/{groupId}', () => {
  it('dono cria um grupo válido', async () => {
    const db = asAlice();
    await assertSucceeds(db.doc(`users/${ALICE}/groups/g1`).set(validGroup));
  });

  it('rejeita grupo com cor fora do formato hex', async () => {
    const db = asAlice();
    await assertFails(
      db.doc(`users/${ALICE}/groups/g2`).set({ ...validGroup, color: 'azul' })
    );
  });

  it('BLOQUEIA exclusão direta de grupo pelo client (regra de negócio: só via Cloud Function)', async () => {
    const db = asAlice();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`users/${ALICE}/groups/g1`).set(validGroup);
    });
    await assertFails(db.doc(`users/${ALICE}/groups/g1`).delete());
  });
});

describe('coleções técnicas (telegramLinks, linkCodes)', () => {
  it('client não lê telegramLinks de jeito nenhum', async () => {
    const db = asAlice();
    await assertFails(db.doc('telegramLinks/12345').get());
  });

  it('usuário consegue criar um linkCode pra si mesmo', async () => {
    const db = asAlice();
    const soon = new Date(Date.now() + 10 * 60 * 1000);
    await assertSucceeds(
      db.doc('linkCodes/A3F9').set({ uid: ALICE, expiresAt: soon })
    );
  });

  it('usuário NÃO consegue criar linkCode pra outra pessoa', async () => {
    const bobDb = asBob();
    const soon = new Date(Date.now() + 10 * 60 * 1000);
    await assertFails(
      bobDb.doc('linkCodes/A3F9').set({ uid: ALICE, expiresAt: soon })
    );
  });

  it('client não consegue LER um linkCode (só criar)', async () => {
    const db = asAlice();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('linkCodes/A3F9').set({ uid: ALICE, expiresAt: new Date() });
    });
    await assertFails(db.doc('linkCodes/A3F9').get());
  });
});
