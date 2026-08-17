'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

const NAV_ITEMS = [
  { href: '/inicio', label: 'Início' },
  { href: '/hoje', label: 'Hoje' },
  { href: '/proximos-dias', label: 'Próximos dias' },
  { href: '/tarefas', label: 'Tarefas' },
  { href: '/grupos', label: 'Grupos' },
  { href: '/revisao-semanal', label: 'Revisão semanal' },
];

export default function Sidebar({ onNewTaskClick }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const initials = getInitials(user?.displayName || user?.email || '?');

  return (
    <aside className="flex w-[248px] flex-shrink-0 flex-col gap-5 border-r border-border bg-surface p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-ink text-sm font-bold text-bg">
          F
        </div>
        <div>
          <div className="text-sm font-bold leading-none">Foco</div>
          <div className="mt-0.5 text-[10px] text-ink-faint">capture, organize, revise</div>
        </div>
      </div>

      <button
        type="button"
        onClick={onNewTaskClick}
        className="flex items-center justify-between rounded-lg bg-ink px-3 py-2.5 text-sm font-bold text-bg"
      >
        Nova tarefa
        <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">Alt+N</span>
      </button>

      <nav className="flex flex-col gap-0.5">
        <div className="mb-0.5 mt-1 px-1.5 text-[10px] font-bold uppercase tracking-wide text-ink-faint">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.href} href={item.href} active={pathname === item.href}>
            {item.label}
          </NavLink>
        ))}
        <div className="mb-0.5 mt-2 px-1.5 text-[10px] font-bold uppercase tracking-wide text-ink-faint">
          Sistema
        </div>
        <NavLink href="/configuracoes" active={pathname === '/configuracoes'}>
          Configurações
        </NavLink>
      </nav>

      <div className="mt-auto flex items-center gap-2.5 border-t border-border pt-3.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-muted text-xs font-bold">
          {initials}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold">{user?.displayName || 'Usuário'}</div>
          <div className="truncate text-[11px] text-ink-faint">{user?.email}</div>
        </div>
      </div>
    </aside>
  );
}

function NavLink({ href, active, children }) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-2.5 py-2 text-[13px] font-semibold ${
        active ? 'bg-ink text-bg' : 'text-ink-soft'
      }`}
    >
      {children}
    </Link>
  );
}

function getInitials(text) {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
