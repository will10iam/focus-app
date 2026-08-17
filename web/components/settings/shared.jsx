export function Card({ title, sub, children }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <h3 className="text-[15px] font-bold">{title}</h3>
      {sub && <p className="mb-4 text-xs text-ink-soft">{sub}</p>}
      {children}
    </div>
  );
}

export function FieldLabel({ children }) {
  return (
    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-ink-soft">
      {children}
    </label>
  );
}

export function Select({ label, value, onChange, options }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-sm text-ink"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ToggleRow({ label, desc, checked, onChange, disabled = false }) {
  return (
    <div className="flex items-center justify-between border-t border-border py-3.5 first:border-t-0 first:pt-0">
      <div>
        <div className="text-sm font-semibold">{label}</div>
        {desc && <div className="text-xs text-ink-faint">{desc}</div>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={`relative h-[22px] w-[38px] flex-shrink-0 rounded-full border border-border disabled:opacity-50 ${
          checked ? 'bg-ink' : 'bg-surface-muted'
        }`}
      >
        <span
          className={`absolute top-[2px] h-4 w-4 rounded-full bg-surface transition-all ${
            checked ? 'left-[18px] bg-bg' : 'left-[2px]'
          }`}
        />
      </button>
    </div>
  );
}
