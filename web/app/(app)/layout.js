'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import RequireAuth from '@/components/auth/RequireAuth';
import Sidebar from '@/components/layout/Sidebar';
import ThemeToggle from '@/components/layout/ThemeToggle';
import OfflineBanner from '@/components/layout/OfflineBanner';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/firebase';
import { TaskModalProvider, useTaskModal } from '@/contexts/TaskModalContext';
import { useForegroundMessages } from '@/hooks/useForegroundMessages';

function AppShellInner({ children }) {
  const { openCreateTask } = useTaskModal();
  useForegroundMessages();

  useEffect(() => {
    function handleKeydown(e) {
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openCreateTask();
      }
    }
    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [openCreateTask]);

  return (
    <div className="flex min-h-screen bg-bg text-ink">
      <Sidebar onNewTaskClick={openCreateTask} />
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-[1120px]">
          <div className="mb-2 flex justify-end">
            <ThemeToggle />
          </div>
          <OfflineBanner />
          {children}
        </div>
      </main>
    </div>
  );
}

function AppShell({ children }) {
  const { user } = useAuth();
  const router = useRouter();
  const [checkingOnboarding, setCheckingOnboarding] = useState(true);

  useEffect(() => {
    let active = true;
    async function check() {
      if (!user) return; // guarda defensiva — ver contexts/AuthContext.jsx
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (!active) return;
      if (!snap.exists() || !snap.data().onboardingCompleted) {
        router.replace('/onboarding');
        return;
      }
      setCheckingOnboarding(false);
    }
    check();
    return () => {
      active = false;
    };
  }, [user, router]);

  if (checkingOnboarding) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-ink" />
      </div>
    );
  }

  return (
    <TaskModalProvider>
      <AppShellInner>{children}</AppShellInner>
    </TaskModalProvider>
  );
}

export default function AppLayout({ children }) {
  return (
    <RequireAuth requireVerified>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
