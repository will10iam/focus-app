'use client';

import { useOnlineStatus } from '@/hooks/useOnlineStatus';

export default function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-coral bg-coral-100 px-3.5 py-2.5 text-xs font-semibold text-coral">
      📡 Você está offline — suas alterações estão salvas e serão sincronizadas quando a conexão
      voltar.
    </div>
  );
}
