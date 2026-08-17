'use client';

import { useState } from 'react';
import AccountTab from '@/components/settings/AccountTab';
import PreferencesTab from '@/components/settings/PreferencesTab';
import NotificationsTab from '@/components/settings/NotificationsTab';
import TelegramTab from '@/components/settings/TelegramTab';

const TABS = [
  { key: 'conta', label: 'Conta', Component: AccountTab },
  { key: 'preferencias', label: 'Preferências', Component: PreferencesTab },
  { key: 'notificacoes', label: 'Notificações', Component: NotificationsTab },
  { key: 'telegram', label: 'Telegram', Component: TelegramTab },
];

export default function ConfiguracoesPage() {
  const [active, setActive] = useState('conta');
  const ActiveComponent = TABS.find((t) => t.key === active)?.Component;

  return (
    <div>
      <h1 className="text-2xl font-bold">Configurações</h1>
      <p className="mb-5 mt-1 text-sm text-ink-soft">Ajuste sua conta, preferências e integrações.</p>

      <div className="grid grid-cols-[180px_1fr] gap-6">
        <nav className="flex flex-col gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActive(tab.key)}
              className={`rounded-lg px-3 py-2 text-left text-sm font-semibold ${
                active === tab.key ? 'bg-surface-muted text-ink' : 'text-ink-soft'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div>{ActiveComponent && <ActiveComponent />}</div>
      </div>
    </div>
  );
}
