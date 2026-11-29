import React, { useState, useEffect } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Flame, RefreshCw, ShieldAlert, Users, Clock, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';

interface WatchMetrics {
  active_instances: number;
  completed_instances: number;
  terminated_instances: number;
  sla_breaches: number;
  node_heatmap: {
    node_id: string;
    node_name: string;
    workflow_name: string;
    count: number;
    severity: 'normal' | 'warning' | 'bottleneck';
  }[];
  timestamp: string;
}

export function MayorFlowWatchDashboard() {
  const [metrics, setMetrics] = useState<WatchMetrics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [reallocating, setReallocating] = useState<boolean>(false);

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/workflows/watch/metrics');
      if (res.ok) {
        const data = await res.json();
        setMetrics(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  const handleDgsEmergencyReallocation = async () => {
    setReallocating(true);
    try {
      const res = await fetch('/api/v1/workflows/timers/check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux',
        },
      });
      if (!res.ok) throw new Error('Erreur lors de la réattribution DGS.');
      const data = await res.json();
      toast.success(
        `Réattribution d'urgence exécutée : ${data.escalated_count} tâche(s) en goulot réassignée(s) à la DGS.`
      );
      fetchMetrics();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setReallocating(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Banner */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614]">
            <Activity size={20} />
          </div>
          <div>
            <h2 className="font-serif text-lg font-normal text-[#171614] tracking-tight">
              MayorFlow Watch — Supervision BAM & Heatmap des Goulots
            </h2>
            <p className="text-xs text-[#706B62]">
              Tableau de bord de pilotage régalien pour la DGS et les Élus. Détectez les points de blocage et régulez la charge communale.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchMetrics}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] hover:text-[#171614] hover:bg-[#ECE7DC] text-xs font-medium transition cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Actualiser</span>
          </button>

          <button
            onClick={handleDgsEmergencyReallocation}
            disabled={reallocating}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[2px] bg-[#A62A22] hover:bg-[#8A231C] text-white font-medium text-xs shadow-xs transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <ShieldAlert size={14} />
            <span>{reallocating ? 'Réattribution…' : 'Réattribution DGS d’Urgence'}</span>
          </button>
        </div>
      </div>

      {/* KPI Paper Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4">
          <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider block">
            Dossiers En Cours
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold font-mono text-[#16379E] tabular-nums">
              {metrics?.active_instances ?? 0}
            </span>
            <span className="text-[11px] text-[#706B62] font-medium">actifs</span>
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4">
          <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider block">
            Dossiers Clôturés
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold font-mono text-[#1E5A3B] tabular-nums">
              {metrics?.completed_instances ?? 0}
            </span>
            <span className="text-[11px] text-[#706B62] font-medium">scellés</span>
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4">
          <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider block">
            Dépassements SLA
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold font-mono text-[#A62A22] tabular-nums">
              {metrics?.sla_breaches ?? 0}
            </span>
            <span className="text-[11px] text-[#706B62] font-medium">urgences</span>
          </div>
        </div>

        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4">
          <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider block">
            Délai Moyen Ville
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold font-mono text-[#945A14] tabular-nums">1.8</span>
            <span className="text-[11px] text-[#706B62] font-medium">jours / dossier</span>
          </div>
        </div>
      </div>

      {/* Thermal Heatmap of Bottlenecks */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#DDD7CB] pb-3">
          <div className="flex items-center gap-2">
            <Flame size={18} className="text-[#A62A22]" />
            <h3 className="text-sm font-medium text-[#171614] tracking-tight">
              Heatmap Thermique des Étapes & Files d'Attente
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="flex items-center gap-1.5 text-[#1E5A3B]">
              <span className="w-2 h-2 rounded-full bg-[#1E5A3B]" /> Fluide (0-2)
            </span>
            <span className="flex items-center gap-1.5 text-[#945A14]">
              <span className="w-2 h-2 rounded-full bg-[#945A14]" /> Vigilance (3-5)
            </span>
            <span className="flex items-center gap-1.5 text-[#A62A22]">
              <span className="w-2 h-2 rounded-full bg-[#A62A22]" /> Goulot Critique (&gt;5)
            </span>
          </div>
        </div>

        {/* Heatmap Nodes Table */}
        <div className="space-y-2">
          {metrics?.node_heatmap && metrics.node_heatmap.length > 0 ? (
            metrics.node_heatmap.map((node, i) => {
              const isBottleneck = node.severity === 'bottleneck';
              const isWarning = node.severity === 'warning';
              return (
                <div
                  key={i}
                  className={`flex items-center justify-between p-3 rounded-[3px] border transition ${
                    isBottleneck
                      ? 'bg-[#FDF5F4] border-[#A62A22]/30 text-[#A62A22]'
                      : isWarning
                      ? 'bg-[#FAF6EE] border-[#945A14]/30 text-[#945A14]'
                      : 'bg-[#FCFBF8] border-[#DDD7CB] text-[#171614]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-[2px] flex items-center justify-center text-xs font-mono font-medium ${
                        isBottleneck
                          ? 'bg-[#A62A22] text-white'
                          : isWarning
                          ? 'bg-[#945A14] text-white'
                          : 'bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614]'
                      }`}
                    >
                      {node.count}
                    </span>
                    <div>
                      <span className="font-medium text-[#171614] block text-xs">{node.node_name}</span>
                      <span className="text-[11px] text-[#706B62] block font-sans">
                        {node.workflow_name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2 py-0.5 rounded-[2px] text-[10px] font-mono uppercase tracking-wider ${
                        isBottleneck
                          ? 'bg-[#FDF5F4] text-[#A62A22] border border-[#A62A22]/30'
                          : isWarning
                          ? 'bg-[#FAF6EE] text-[#945A14] border border-[#945A14]/30'
                          : 'bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30'
                      }`}
                    >
                      {isBottleneck ? 'Goulot Bloquant' : isWarning ? 'Tension Modérée' : 'Débit Optimal'}
                    </span>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-8 text-center text-[#706B62] text-xs">
              Aucun goulot d'étranglement détecté sur les circuits actifs.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
