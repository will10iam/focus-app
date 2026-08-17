const assert = require('assert');
const { createFakeFirestore } = require('./fakeFirestore');
const { sendTestNotificationLogic } = require('./sendTestNotification');

// mock mínimo do Firebase Admin Messaging — só cobre o método que usamos
function createFakeMessaging({ shouldFail = false } = {}) {
  const calls = [];
  return {
    calls,
    async sendEachForMulticast(payload) {
      calls.push(payload);
      if (shouldFail) throw new Error('falha simulada de rede');
      return { successCount: payload.tokens.length, failureCount: 0 };
    },
  };
}

async function run() {
  // --- Caso 1: usuário com tokens -> envia e retorna sucesso ---
  {
    const db = createFakeFirestore({
      'users/alice/fcmTokens/t1': { token: 'TOKEN_A', platform: 'web' },
      'users/alice/fcmTokens/t2': { token: 'TOKEN_B', platform: 'web' },
    });
    const messaging = createFakeMessaging();

    const result = await sendTestNotificationLogic({ db, messaging, uid: 'alice' });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.sent, 2);
    assert.strictEqual(messaging.calls.length, 1);
    assert.deepStrictEqual(messaging.calls[0].tokens.sort(), ['TOKEN_A', 'TOKEN_B']);
    console.log('✅ Caso 1: envia pra todos os tokens do usuário e retorna sucesso');
  }

  // --- Caso 2: usuário sem nenhum token -> bloqueia com mensagem clara ---
  {
    const emptyDb = createFakeFirestore({});
    const messaging = createFakeMessaging();

    let errorCode = null;
    try {
      await sendTestNotificationLogic({ db: emptyDb, messaging, uid: 'bob' });
    } catch (err) {
      errorCode = err.code;
    }
    assert.strictEqual(errorCode, 'failed-precondition');
    assert.strictEqual(messaging.calls.length, 0, 'não deveria nem tentar enviar sem tokens');
    console.log('✅ Caso 2: sem tokens, bloqueia antes de tentar enviar (não gasta cota do FCM à toa)');
  }

  // --- Caso 3: tokens de OUTRO usuário não entram no envio ---
  {
    const db = createFakeFirestore({
      'users/alice/fcmTokens/t1': { token: 'TOKEN_ALICE' },
      'users/bob/fcmTokens/t1': { token: 'TOKEN_BOB' },
    });
    const messaging = createFakeMessaging();

    await sendTestNotificationLogic({ db, messaging, uid: 'alice' });

    assert.deepStrictEqual(messaging.calls[0].tokens, ['TOKEN_ALICE']);
    console.log('✅ Caso 3: isolamento entre usuários — só os tokens do chamador entram no envio');
  }

  console.log('\n🎉 Todos os testes de sendTestNotification passaram.');
}

run().catch((err) => {
  console.error('❌ Teste falhou:', err);
  process.exit(1);
});
