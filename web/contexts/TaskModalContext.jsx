'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import TaskFormModal from '@/components/tasks/TaskFormModal';

const TaskModalContext = createContext(null);

export function TaskModalProvider({ children }) {
  const [state, setState] = useState(null); // null | { mode: 'create' } | { mode: 'edit', task }

  const openCreateTask = useCallback(() => setState({ mode: 'create' }), []);
  const openEditTask = useCallback((task) => setState({ mode: 'edit', task }), []);
  const close = useCallback(() => setState(null), []);

  return (
    <TaskModalContext.Provider value={{ openCreateTask, openEditTask }}>
      {children}
      {state && <TaskFormModal mode={state.mode} initialTask={state.task} onClose={close} />}
    </TaskModalContext.Provider>
  );
}

export function useTaskModal() {
  const ctx = useContext(TaskModalContext);
  if (!ctx) {
    throw new Error('useTaskModal precisa ser usado dentro de um <TaskModalProvider>.');
  }
  return ctx;
}
