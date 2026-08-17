# PWA e cache offline

> ⚠️ **Atualização**: o sistema de push (FCM) descrito neste documento foi
> **implementado de verdade** depois que este documento foi escrito — ver
> `web/lib/fcm.js`, `web/scripts/generate-sw.js`,
> `web/hooks/useForegroundMessages.js`, e a Cloud Function
> `functions/sendTestNotification.js`. O texto abaixo descreve o
> *raciocínio* por trás das decisões (por que gerar o Service Worker a
> partir do `.env.local`, por que só o dispositivo atual é removido ao
> desativar, etc.) — ainda vale a leitura, só não trate mais como "a
> implementar".

## Mudança de decisão: offline agora permite escrever também

Decisão anterior era "offline = só leitura" — isso *exigia* desabilitar botões de escrita manualmente, porque o Firestore por padrão permite escrever offline (fila local, sincroniza sozinho quando a conexão volta). Agora a decisão é usar esse comportamento nativo direto — **sem trabalho extra pra restringir nada**.

## O princípio novo, bem mais simples

> **Se a ação é uma escrita direta no Firestore → funciona offline.**
> **Se a ação depende de uma Cloud Function ou do Firebase Auth → precisa de internet.**

Por quê essa divisão: escritas no Firestore ficam numa fila local (IndexedDB) e sincronizam sozinhas. Já uma Cloud Function (`deleteGroup`, por exemplo) ou uma operação do Firebase Auth (trocar senha, login) é uma **chamada de rede de verdade** — não tem fila local pra isso, precisa de resposta do servidor na hora.

| Ação | Offline funciona? | Por quê |
|---|---|---|
| Criar/editar/concluir/excluir tarefa | ✅ Sim | Escrita direta no Firestore |
| Criar/editar grupo | ✅ Sim | Escrita direta no Firestore |
| Criação rápida por texto | ✅ Sim | O parser (`parser.js`) roda 100% no navegador, sem chamada de rede |
| Revisão semanal (ler métricas e planejar próxima semana) | ✅ Sim | Só leitura/escrita de tarefas já carregadas |
| **Excluir grupo** | ❌ Não | Passa pela Cloud Function `deleteGroup` (Callable) |
| Vincular/desvincular Telegram | ❌ Não | Depende do bot responder — e usar o Telegram também exige internet |
| Enviar notificação de teste | ❌ Não | Chama uma Cloud Function |
| Trocar senha, login, cadastro | ❌ Não | Operações do Firebase Auth, sempre precisam de rede |

## As duas camadas que compõem o PWA

### 1. App Shell (HTML/CSS/JS) — cache via Service Worker

É o que faz o app **abrir** sem internet (a interface em si, não os dados). Usamos `next-pwa`, que gera o service worker automaticamente a partir de uma config no `next.config.js`.

```js
// next.config.js
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development', // service worker atrapalha o hot-reload em dev
});

module.exports = withPWA({
  // resto da config do Next.js
});
```

**Estratégia de cache dos assets:** `next-pwa` já vem com uma config padrão (Workbox por baixo dos panos) que funciona bem pro nosso caso — `NetworkFirst` pra páginas HTML (tenta buscar a versão mais nova, cai pro cache se offline) e `CacheFirst` pra assets estáticos (JS/CSS/fontes, que não mudam a cada deploy). Não precisamos customizar isso pro MVP.

### 2. Dados (tarefas, grupos) — persistência offline do Firestore, agora COM escrita

```js
// lib/firebase.js
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(), // permite abrir o app em mais de uma aba sem conflito
  }),
});
```

Igual antes — a diferença é que agora a gente **não** adiciona nenhuma restrição em cima disso. O comportamento padrão do SDK (ler E escrever offline, sincronizando sozinho) é exatamente o que queremos.

---

## Padrão de código importante: não usar `await` em escritas na UI

Isso é sutil mas importante documentar antes de codar: quando o app está offline, a Promise que `setDoc()`/`updateDoc()`/`addDoc()` retorna **fica pendente** até a escrita ser confirmada pelo servidor — ou seja, se o código faz `await updateDoc(...)` dentro do clique do checkbox de "concluir tarefa", a interface trava esperando internet voltar, mesmo a tarefa já tendo sido marcada como concluída localmente.

**O jeito certo:** tratar escritas como "dispare e esqueça" (fire-and-forget) — a atualização da tela vem do listener em tempo real (`onSnapshot`), não da Promise da escrita:

```js
// ERRADO — trava a UI esperando sincronizar
async function completeTask(taskId) {
  await updateDoc(doc(db, 'users', uid, 'tasks', taskId), { status: 'concluida' });
  // usuário offline fica esperando aqui indefinidamente
}

// CERTO — atualização otimista via listener, erro tratado à parte
function completeTask(taskId) {
  updateDoc(doc(db, 'users', uid, 'tasks', taskId), { status: 'concluida' })
    .catch((err) => {
      // só dispara se a escrita for REJEITADA de vez (ex: falhou nas Security
      // Rules ao sincronizar) — não dispara só por estar offline
      showErrorToast('Não foi possível salvar essa alteração.');
    });
  // a lista de tarefas já reflete a mudança na hora, via onSnapshot
}
```

## Indicador visual de "ainda sincronizando"

O Firestore expõe isso de graça via metadata do snapshot — `snapshot.metadata.hasPendingWrites`. Dá pra mostrar um indicador discreto (um pontinho, um ícone de "↻") nas tarefas que foram criadas/editadas offline e ainda não confirmaram com o servidor:

```js
onSnapshot(query(...), { includeMetadataChanges: true }, (snapshot) => {
  snapshot.docChanges().forEach((change) => {
    const isPending = change.doc.metadata.hasPendingWrites;
    // usar isPending pra mostrar o indicador na tarefa
  });
});
```

## Banner offline — agora informativo, não bloqueante

Antes o banner avisava "só leitura". Agora ele só informa que a sincronização vai acontecer depois — não é mais um aviso de restrição:

> 📡 Você está offline — suas alterações estão salvas e serão sincronizadas quando a conexão voltar.

## O que continua bloqueado, e como sinalizar isso

Só as ações que dependem de Cloud Function/Auth (tabela acima). A UI ainda usa o mesmo hook `useOnlineStatus()` de antes, só que agora aplicado em bem menos lugares:

```js
// hooks/useOnlineStatus.js
import { useEffect, useState } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(true); // assume online no primeiro render (evita flash no SSR)

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return isOnline;
}
```

Usado só em: botão "Excluir" na tela de Grupos, botão "Vincular Telegram"/"Desvincular", botão "Enviar notificação de teste", e nos formulários do Firebase Auth (login/cadastro/troca de senha).

---

## Manifest (instalabilidade)

```json
{
  "name": "Foco — capture, organize, revise",
  "short_name": "Foco",
  "description": "Gerenciador de tarefas pessoal, com integração ao Telegram.",
  "start_url": "/inicio",
  "display": "standalone",
  "background_color": "#F2F6F1",
  "theme_color": "#0A0A0A",
  "orientation": "portrait-primary",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/icon-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

**Pendência real**: os ícones (`icon-192.png`, `icon-512.png`, `icon-maskable.png`) ainda não existem — vão precisar ser gerados a partir da marca "F" que usamos nos wireframes (fundo preto `#0A0A0A`, "F" em `#F2F6F1`) numa ferramenta de export de ícone PWA (ex: [realfavicongenerator.net](https://realfavicongenerator.net) ou [maskable.app](https://maskable.app) pro ícone maskable especificamente, que precisa de margem de segurança pra não cortar em formatos de ícone redondos/quadrados de diferentes Android).

**Nota sobre tema claro/escuro no manifest**: o `theme_color`/`background_color` do manifest são fixos (não reagem ao toggle claro/escuro do app — isso é uma limitação da spec de Web App Manifest, não nossa). Deixei `background_color: #F2F6F1` (claro) porque é o que aparece na splash screen de abertura do PWA, independente do tema escolhido depois.

---

## Resumo do que falta implementar (quando chegarmos na fase de código)

1. `next-pwa` configurado no `next.config.js`
2. `manifest.json` + os 3 ícones (pendência de asset, não de código)
3. `initializeFirestore` com `persistentLocalCache` (sem restrição adicional de escrita)
4. Hook `useOnlineStatus` — usado só nas ações que dependem de Cloud Function/Auth
5. Componente `<OfflineBanner />` informativo no layout raiz
6. Indicador de "sincronizando" nas tarefas com `hasPendingWrites: true`
7. Revisão de todo lugar que escreve no Firestore pra garantir o padrão fire-and-forget (sem `await` bloqueando a UI)

