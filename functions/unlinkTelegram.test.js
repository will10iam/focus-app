const assert = require('assert');
const { createFakeFirestore } = require('./fakeFirestore');
const { unlinkTelegramLogic } = require('./unlinkTelegram');

async function run() {
  // --- Caso 1: usuário vinculado -> limpa os dois lados ---
  {
    const db = createFakeFirestore({
      'users/alice': {
        name: 'Alice',
        telegram: { linked: true, chatId: '555111', remindersEnabled: true, dailySummaryEnabled: true },
      },
      'telegramLinks/555111': { uid: 'alice' },
    });

    await unlinkTelegramLogic({ db, uid: 'alice' });

    const userCheck = await db.collection('users').doc('alice').get();
    assert.strictEqual(userCheck.data().telegram.linked, false, 'telegram.linked deveria ser false');
    assert.strictEqual(userCheck.data().telegram.chatId, null, 'chatId deveria ser limpo');

    const linkCheck = await db.collection('telegramLinks').doc('555111').get();
    assert.strictEqual(linkCheck.exists, false, 'telegramLinks/555111 deveria ter sido apagado');
    console.log('✅ Caso 1: desvincula e limpa telegramLinks corretamente');
  }

  // --- Caso 2: usuário nunca vinculou (sem telegram.chatId) -> não quebra ---
  {
    const db = createFakeFirestore({
      'users/bob': { name: 'Bob' }, // sem campo telegram nenhum
    });

    await unlinkTelegramLogic({ db, uid: 'bob' });

    const userCheck = await db.collection('users').doc('bob').get();
    assert.strictEqual(userCheck.data().telegram.linked, false);
    console.log('✅ Caso 2: usuário sem vínculo prévio não quebra, só garante linked=false');
  }

  // --- Caso 3: telegramLinks de OUTRO usuário não é afetado ---
  {
    const db = createFakeFirestore({
      'users/alice': { telegram: { linked: true, chatId: '555111' } },
      'telegramLinks/555111': { uid: 'alice' },
      'telegramLinks/999222': { uid: 'bob' },
    });

    await unlinkTelegramLogic({ db, uid: 'alice' });

    const bobLinkCheck = await db.collection('telegramLinks').doc('999222').get();
    assert.strictEqual(bobLinkCheck.exists, true, 'telegramLinks do Bob não deveria ser afetado');
    console.log('✅ Caso 3: isolamento entre usuários — só o telegramLinks do chamador é apagado');
  }

  console.log('\n🎉 Todos os testes de unlinkTelegram passaram.');
}

run().catch((err) => {
  console.error('❌ Teste falhou:', err);
  process.exit(1);
});
