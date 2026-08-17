'use client';

import { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/hooks/useAuth';
import { useUserDoc } from '@/hooks/useUserDoc';
import { REMINDER_LABELS } from '@/lib/reminders';
import { Card, Select, ToggleRow } from './shared';

const DEFAULTS = {
  defaultPriority: 'media',
  defaultReminder: 'on_time',
  defaultView: 'list',
  showCompletedTasks: true,
};

export default function PreferencesTab() {
  const { user } = useAuth();
  const { data: userDoc, loading } = useUserDoc();
  const [prefs, setPrefs] = useState(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (userDoc?.preferences) {
      setPrefs({ ...DEFAULTS, ...userDoc.preferences });
    }
  }, [userDoc]);

  function update(key, value) {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), { preferences: prefs });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-8 text-center text-xs text-ink-faint">Carregando...</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title="Padrões de tarefa" sub="Valores pré-preenchidos ao criar uma nova tarefa.">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Prioridade padrão"
            value={prefs.defaultPriority}
            onChange={(v) => update('defaultPriority', v)}
            options={[
              ['baixa', 'Baixa'],
              ['media', 'Média'],
              ['alta', 'Alta'],
              ['urgente', 'Urgente'],
            ]}
          />
          <Select
            label="Lembrete padrão"
            value={prefs.defaultReminder}
            onChange={(v) => update('defaultReminder', v)}
            options={Object.entries(REMINDER_LABELS)}
          />
        </div>
      </Card>

      <Card title="Interface" sub="Comportamento padrão das telas do app.">
        <ToggleRow
          label="Exibir tarefas concluídas"
          desc="Mostra tarefas concluídas na listagem padrão."
          checked={prefs.showCompletedTasks}
          onChange={(v) => update('showCompletedTasks', v)}
        />
      </Card>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-ink px-4 py-2.5 text-sm font-bold text-bg disabled:opacity-60"
        >
          {saving ? 'Salvando...' : 'Salvar preferências'}
        </button>
        {saved && <span className="text-xs font-semibold text-green">Salvo!</span>}
      </div>
    </div>
  );
}
