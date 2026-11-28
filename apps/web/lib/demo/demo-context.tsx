'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { isDemoModeActive, activateDemoMode, deactivateDemoMode } from './demo-service';
import { DEMO_STUDENT, type DemoStudentProfile } from './demo-fixtures';

interface DemoContextValue {
  isDemoMode: boolean;
  student: DemoStudentProfile;
  enableDemoMode: () => void;
  disableDemoMode: () => void;
  toggleDemoMode: () => void;
}

const DemoContext = createContext<DemoContextValue | undefined>(undefined);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  useEffect(() => {
    setIsDemoMode(isDemoModeActive());
  }, []);

  const enableDemoMode = useCallback(() => {
    activateDemoMode();
    setIsDemoMode(true);
    router.refresh();
  }, [router]);

  const disableDemoMode = useCallback(() => {
    deactivateDemoMode();
    setIsDemoMode(false);
    router.refresh();
  }, [router]);

  const toggleDemoMode = useCallback(() => {
    if (isDemoMode) {
      disableDemoMode();
    } else {
      enableDemoMode();
    }
  }, [isDemoMode, enableDemoMode, disableDemoMode]);

  return (
    <DemoContext.Provider
      value={{
        isDemoMode,
        student: DEMO_STUDENT,
        enableDemoMode,
        disableDemoMode,
        toggleDemoMode,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemoMode(): DemoContextValue {
  const context = useContext(DemoContext);
  if (!context) {
    // Provide a safe fallback if used outside DemoProvider
    const active = typeof window !== 'undefined' ? isDemoModeActive() : false;
    return {
      isDemoMode: active,
      student: DEMO_STUDENT,
      enableDemoMode: activateDemoMode,
      disableDemoMode: deactivateDemoMode,
      toggleDemoMode: () => (active ? deactivateDemoMode() : activateDemoMode()),
    };
  }
  return context;
}
