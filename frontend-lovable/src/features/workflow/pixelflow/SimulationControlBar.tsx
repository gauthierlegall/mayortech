import React, { useState } from 'react';
import { Play, Pause, RotateCcw, FastForward, CheckCircle2, AlertTriangle, XCircle, Clock, ShieldAlert } from 'lucide-react';

export type SimulationScenario = 'nominal' | 'missing_docs' | 'rejection' | 'sla_timeout';

interface SimulationControlBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onStep: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  currentScenario: SimulationScenario;
  onScenarioChange: (scenario: SimulationScenario) => void;
  activeStepName: string;
}

export function SimulationControlBar({
  isPlaying,
  onTogglePlay,
  onReset,
  onStep,
  speed,
  onSpeedChange,
  currentScenario,
  onScenarioChange,
  activeStepName,
}: SimulationControlBarProps) {
  const scenarios: { id: SimulationScenario; label: string; icon: React.ReactNode; color: string }[] = [
    {
      id: 'nominal',
      label: 'Voie Royale (Nominal)',
      icon: <CheckCircle2 size={14} className="text-emerald-400" />,
      color: 'border-emerald-500/40 hover:bg-muted text-green-800',
    },
    {
      id: 'missing_docs',
      label: 'Pièces Manquantes',
      icon: <AlertTriangle size={14} className="text-amber-400" />,
      color: 'border-amber-500/40 hover:bg-muted text-amber-800',
    },
    {
      id: 'rejection',
      label: 'Rejet PLU / Non-conforme',
      icon: <XCircle size={14} className="text-rose-400" />,
      color: 'border-rose-500/40 hover:bg-muted text-red-800',
    },
    {
      id: 'sla_timeout',
      label: 'Escalade SLA DGS',
      icon: <ShieldAlert size={14} className="text-cyan-400" />,
      color: 'border-cyan-500/40 hover:bg-muted text-foreground',
    },
  ];

  return (
    <div className="bg-background border border-border rounded-xl p-3  flex flex-wrap items-center justify-between gap-4 font-mono text-xs">
      {/* Transport Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={onTogglePlay}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition active:scale-95 shadow-md ${
            isPlaying
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
          }`}
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          <span>{isPlaying ? 'PAUSE' : 'LANCER'}</span>
        </button>

        <button
          onClick={onStep}
          disabled={isPlaying}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition"
          title="Avancer d'un pas"
        >
          <FastForward size={14} />
          <span>PAS À PAS</span>
        </button>

        <button
          onClick={onReset}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-background text-foreground hover:bg-muted transition"
          title="Réinitialiser la simulation"
        >
          <RotateCcw size={14} />
          <span>RESET</span>
        </button>

        {/* Speed Toggles */}
        <div className="flex items-center ml-2 bg-background border border-border rounded-lg p-0.5">
          {[0.5, 1, 2, 4].map((s) => (
            <button
              key={s}
              onClick={() => onSpeedChange(s)}
              className={`px-2 py-0.5 rounded text-[11px] font-bold transition ${
                speed === s
                  ? 'bg-cyan-500 text-slate-950 shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Scenario Selector Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-1">
        <span className="text-muted-foreground text-[10px] uppercase font-bold tracking-wider mr-1">
          Scénario :
        </span>
        {scenarios.map((sc) => {
          const isSelected = currentScenario === sc.id;
          return (
            <button
              key={sc.id}
              onClick={() => onScenarioChange(sc.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition text-[11px] ${
                isSelected
                  ? `bg-background shadow-sm font-bold ring-1 ring-offset-1 ring-offset-background ${sc.color}`
                  : 'border-border bg-muted text-muted-foreground hover:text-foreground hover:border-border'
              }`}
            >
              {sc.icon}
              <span>{sc.label}</span>
            </button>
          );
        })}
      </div>

      {/* Current step */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 bg-background border border-border px-3 py-1 rounded-lg text-foreground text-[11px]">
          <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 " />
          <span className="text-muted-foreground">Étape en cours</span>
          <span className="text-foreground font-semibold truncate max-w-[200px]">{activeStepName}</span>
        </div>
      </div>
    </div>
  );
}
