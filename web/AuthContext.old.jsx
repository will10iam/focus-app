'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

const AuthContext = createContext(null);

/**
 * Monta UMA ÚNICA inscrição no onAuthStateChanged do Firebase, na raiz do
 * app (ver app/layout.js). Antes, cada componente que chamava useAuth()
 * (Sidebar, RequireAuth, AppShell, OnboardingWizard...) criava sua PRÓPRIA
 * inscrição independente — e como onAuthStateChanged resolve de forma
 * assíncrona, componentes montados "depois" de outros (ex: AppShell dentro
 * de RequireAuth) renderizavam pelo menos uma vez com `user` ainda null,
 * mesmo com o RequireAuth já tendo confirmado o login. Isso causava
 * `Cannot read properties of null (reading 'uid')` em qualquer código que
 * assumisse `user` sempre preenchido assim que a tela renderizava.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verifiedOverride, setVerifiedOverride] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      console.log('[Auth] onAuthStateChanged →', nextUser ? `logado como ${nextUser.uid}` : 'deslogado');
      setUser(nextUser);
      setVerifiedOverride(null);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        console.log('[Auth] getRedirectResult →', result ? `sucesso, uid ${result.user.uid}` : 'null (sem redirect pendente)');
        if (!result) return;
        const userRef = doc(db, 'users', result.user.uid);
        const existing = await getDoc(userRef);
        if (!existing.exists()) {
          await setDoc(userRef, {
            name: result.user.displayName || '',
            email: result.user.email || '',
            photoURL: result.user.photoURL || null,
            createdAt: serverTimestamp(),
            onboardingCompleted: false,
          });
        }
      })
      .catch((err) => {
        console.error('[Auth] getRedirectResult FALHOU →', err.code, err.message);
      });
  }, []);

  const signUp = useCallback(async (name, email, password) => {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(credential.user, { displayName: name });
    await sendEmailVerification(credential.user);
    await setDoc(doc(db, 'users', credential.user.uid), {
      name,
      email,
      photoURL: null,
      createdAt: serverTimestamp(),
      onboardingCompleted: false,
    });
    return credential.user;
  }, []);

  const signIn = useCallback(
    (email, password) => signInWithEmailAndPassword(auth, email, password),
    []
  );

  const signInWithGoogle = useCallback(() => {
    const provider = new GoogleAuthProvider();
    return signInWithRedirect(auth, provider);
  }, []);

  const logout = useCallback(() => firebaseSignOut(auth), []);
  const resetPassword = useCallback((email) => sendPasswordResetEmail(auth, email), []);

  const resendVerification = useCallback(() => {
    if (!auth.currentUser) throw new Error('Nenhum usuário logado.');
    return sendEmailVerification(auth.currentUser);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    setVerifiedOverride(auth.currentUser.emailVerified);
    return auth.currentUser;
  }, []);

  const value = {
    user,
    loading,
    emailVerified: verifiedOverride ?? (user?.emailVerified ?? false),
    signUp,
    signIn,
    signInWithGoogle,
    logout,
    resetPassword,
    resendVerification,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth precisa ser usado dentro de um <AuthProvider>.');
  }
  return ctx;
}
