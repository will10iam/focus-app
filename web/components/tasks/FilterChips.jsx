'use client';

export default function FilterChips({ groups, activeGroupId, onSelectGroup }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <Chip active={!activeGroupId} onClick={() => onSelectGroup(null)}>
        Todas
      </Chip>
      {groups.map((g) => (
        <Chip key={g.id} active={activeGroupId === g.id} onClick={() => onSelectGroup(g.id)}>
          {g.icon} {g.name}
        </Chip>
      ))}
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
        active ? 'border-ink bg-ink text-bg' : 'border-border bg-surface text-ink-soft'
      }`}
    >
      {children}
    </button>
  );
}
