export const dynamic = 'force-static';

export default function manifest() {
  return {
    name: 'Foco — capture, organize, revise',
    short_name: 'Foco',
    description: 'Gerenciador de tarefas pessoal, com integração ao Telegram.',
    start_url: '/inicio',
    display: 'standalone',
    background_color: '#F2F6F1',
    theme_color: '#0A0A0A',
    orientation: 'portrait-primary',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
