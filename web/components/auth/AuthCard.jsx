'use client';

import ThemeToggle from '@/components/layout/ThemeToggle';

export default function AuthCard({ children, wide = false }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-5 py-10">
      <ThemeToggle className="fixed right-5 top-5" />
      <div className={`w-full ${wide ? 'max-w-[520px]' : 'max-w-[380px]'}`}>
        <div className="mb-6 flex flex-col items-center gap-2.5 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-lg font-bold text-bg">
            F
          </div>
          <h1 className="text-xl font-bold">Foco</h1>
          <p className="text-xs text-ink-faint">Capture, trie e revise.</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-7">{children}</div>
      </div>
    </div>
  );
}
