const PRIORITY_STYLES = {
  baixa: 'bg-surface-muted text-ink-faint',
  media: 'bg-surface-muted text-ink-soft',
  alta: 'bg-coral-100 text-coral',
  urgente: 'bg-red-100 text-red',
};
const PRIORITY_LABELS = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };

export function PriorityBadge({ priority }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.media;
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${style}`}>
      {PRIORITY_LABELS[priority] || priority}
    </span>
  );
}

export function GroupBadge({ group }) {
  if (!group) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10.5px] font-bold text-ink-soft">
      {group.icon} {group.name}
    </span>
  );
}

const RECURRENCE_LABELS = { daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal' };

export function RecurrenceBadge({ type }) {
  if (!type || type === 'none') return null;
  return (
    <span className="rounded-full bg-coral-100 px-2 py-0.5 text-[10.5px] font-bold text-coral">
      🔁 {RECURRENCE_LABELS[type] || type}
    </span>
  );
}
