const assert = require('assert');
const { createFakeFirestore } = require('./fakeFirestore');
const { deleteGroupLogic } = require('./deleteGroup');

async function run() {
  // --- Caso 1: grupo sem tarefas -> deve excluir com sucesso ---
  {
    const db = createFakeFirestore({
      'users/alice/groups/g1': { name: 'Pessoal' },
      'users/alice/groups/g2': { name: 'Trabalho' },
    });
    await deleteGroupLogic({ db, uid: 'alice', groupId: 'g1' });
    const check = await db.collection('users').doc('alice').collection('groups').doc('g1').get();
    assert.strictEqual(check.exists, false, 'grupo deveria ter sido excluído');
    console.log('✅ Caso 1: grupo sem tarefas é excluído com sucesso');
  }

  // --- Caso 2: grupo COM tarefa vinculada -> deve bloquear ---
  {
    const db = createFakeFirestore({
      'users/alice/groups/g1': { name: 'Pessoal' },
      'users/alice/tasks/t1': { title: 'Pagar boleto', groupId: 'g1' },
    });
    let threw = false;
    let errorCode = null;
    try {
      await deleteGroupLogic({ db, uid: 'alice', groupId: 'g1' });
    } catch (err) {
      threw = true;
      errorCode = err.code;
    }
    assert.strictEqual(threw, true, 'deveria ter lançado erro');
    assert.strictEqual(errorCode, 'failed-precondition');
    const check = await db.collection('users').doc('alice').collection('groups').doc('g1').get();
    assert.strictEqual(check.exists, true, 'grupo NÃO deveria ter sido excluído');
    console.log('✅ Caso 2: grupo com tarefa vinculada é bloqueado (grupo continua existindo)');
  }

  // --- Caso 3: grupo inexistente -> not-found ---
  {
    const db = createFakeFirestore({});
    let errorCode = null;
    try {
      await deleteGroupLogic({ db, uid: 'alice', groupId: 'inexistente' });
    } catch (err) {
      errorCode = err.code;
    }
    assert.strictEqual(errorCode, 'not-found');
    console.log('✅ Caso 3: grupo inexistente retorna not-found');
  }

  // --- Caso 4: excluir o ÚLTIMO grupo é PERMITIDO (decisão do produto) ---
  {
    const db = createFakeFirestore({
      'users/alice/groups/unico': { name: 'Geral' },
    });
    await deleteGroupLogic({ db, uid: 'alice', groupId: 'unico' });
    const remaining = await db.collection('users').doc('alice').collection('groups').get();
    assert.strictEqual(remaining.docs.length, 0);
    console.log('✅ Caso 4: excluir o último grupo restante é permitido, fica 0 grupos');
  }

  // --- Caso 5: tarefa de OUTRO usuário com mesmo groupId não deve interferir ---
  {
    const db = createFakeFirestore({
      'users/alice/groups/g1': { name: 'Pessoal' },
      'users/bob/tasks/t1': { title: 'Tarefa do Bob', groupId: 'g1' }, // groupId coincide, mas é doc de outro usuário
    });
    await deleteGroupLogic({ db, uid: 'alice', groupId: 'g1' });
    const check = await db.collection('users').doc('alice').collection('groups').doc('g1').get();
    assert.strictEqual(check.exists, false, 'grupo da Alice deveria ter sido excluído (tarefa é do Bob, não interfere)');
    console.log('✅ Caso 5: isolamento entre usuários funciona corretamente na busca de tarefas');
  }

  console.log('\n🎉 Todos os testes de deleteGroup passaram.');
}

run().catch((err) => {
  console.error('❌ Teste falhou:', err);
  process.exit(1);
});
