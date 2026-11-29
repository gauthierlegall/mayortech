import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { ValidationDossier, INITIAL_DOSSIERS } from './validationData';
import {useWorkspace} from '../../workspace/context';
import {workflowPresentation, type WorkflowPresentation} from '../workflow-presentation.mjs';

interface ValidationDossiersContextType {
  dossiers: ValidationDossier[];
  setDossiers: React.Dispatch<React.SetStateAction<ValidationDossier[]>>;
  updateDossier: (id: string, partial: Partial<ValidationDossier>) => void;
  addDossier: (newDossier: ValidationDossier) => void;
  getDossier: (id: string) => ValidationDossier | undefined;
}

const ValidationDossiersContext = createContext<ValidationDossiersContextType | null>(null);

export function ValidationDossiersProvider({ children }: { children: React.ReactNode }) {
  const {session, bootstrap}=useWorkspace();
  const mode=workflowPresentation(session, bootstrap?.access);
  return <ValidationSession key={mode} mode={mode}>{children}</ValidationSession>;
}

function ValidationSession({children, mode}: {children: React.ReactNode; mode: WorkflowPresentation}) {
  const [dossiers, applyDossiers] = useState<ValidationDossier[]>(mode === 'unavailable' ? [] : INITIAL_DOSSIERS);
  const setDossiers: React.Dispatch<React.SetStateAction<ValidationDossier[]>> = useCallback((next) => {
    if (mode === 'simulation') applyDossiers(next);
  }, [mode]);

  const updateDossier = useCallback((id: string, partial: Partial<ValidationDossier>) => {
    setDossiers((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...partial } : d))
    );
  }, [setDossiers]);

  const addDossier = useCallback((newDossier: ValidationDossier) => {
    setDossiers((prev) => [newDossier, ...prev.filter((d) => d.id !== newDossier.id)]);
  }, [setDossiers]);

  const getDossier = useCallback(
    (id: string) => dossiers.find((d) => d.id === id),
    [dossiers]
  );

  const value = useMemo(
    () => ({
      dossiers,
      setDossiers,
      updateDossier,
      addDossier,
      getDossier,
    }),
    [dossiers, setDossiers, updateDossier, addDossier, getDossier]
  );

  return (
    <ValidationDossiersContext.Provider value={value}>
      {children}
    </ValidationDossiersContext.Provider>
  );
}

export function useValidationDossiers(): ValidationDossiersContextType {
  const ctx = useContext(ValidationDossiersContext);
  if (!ctx) {
    throw new Error('useValidationDossiers must be used within a ValidationDossiersProvider');
  }
  return ctx;
}
