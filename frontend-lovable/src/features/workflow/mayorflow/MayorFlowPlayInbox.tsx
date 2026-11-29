import React, { useState, useEffect } from 'react';
import { Inbox, CheckCircle2, Clock, AlertTriangle, ShieldCheck, User, Search, Filter, ArrowUpRight, Play, RefreshCw, HandMetal } from 'lucide-react';
import { toast } from 'sonner';
import { MayorFlowTaskExecutionModal } from './MayorFlowTaskExecutionModal';

export function MayorFlowPlayInbox() {
  const [activeTab, setActiveTab] = useState<'my_tasks' | 'service_pool' | 'initiated' | 'completed'>('my_tasks');
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [commissionFilter, setCommissionFilter] = useState<string>('all');
  const [executingTask, setExecutingTask] = useState<any | null>(null);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/workflows/tasks/inbox');
      if (res.ok) {
        const data = await res.json();
        setTasks(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleClaim = async (task: any) => {
    try {
      const res = await fetch(`/api/v1/workflows/tasks/${task.id}/claim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux',
        },
      });
      if (!res.ok) {
        throw new Error('Erreur lors de la prise en charge.');
      }
      toast.success(`Tâche « ${task.node_name} » prise en charge avec succès !`);
      fetchTasks();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Filter tasks based on activeTab, search, commission
  const filteredTasks = tasks.filter((t) => {
    if (commissionFilter !== 'all' && t.assigned_commission && t.assigned_commission !== commissionFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchKey = (t.business_key || '').toLowerCase().includes(q);
      const matchName = (t.node_name || '').toLowerCase().includes(q);
      const matchWf = (t.workflow_name || '').toLowerCase().includes(q);
      if (!matchKey && !matchName && !matchWf) return false;
    }
    if (activeTab === 'service_pool') {
      return !t.assigned_user_id;
    }
    if (activeTab === 'my_tasks') {
      return !!t.assigned_user_id || true; // In demo show available
    }
    return true;
  });

  return (
    <div className="space-y-4 font-sans text-[#171614]">
      {/* Top Banner */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614]">
            <Inbox size={20} />
          </div>
          <div>
            <h2 className="font-serif text-lg font-normal text-[#171614] tracking-tight">
              MayorFlow Play — Boîte de Réception des Tâches Métier
            </h2>
            <p className="text-xs text-[#706B62]">
              Interface souveraine de traitement des dossiers communaux. Suivez vos délais réglementaires et traitez vos visas en direct.
            </p>
          </div>
        </div>

        <button
          onClick={fetchTasks}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] text-xs transition cursor-pointer"
          title="Actualiser les tâches"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Tabs and Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD7CB] pb-3">
        {/* Tabs */}
        <div className="flex items-center gap-1 bg-[#F4F1EA] p-0.5 rounded-[4px] border border-[#DDD7CB]">
          <button
            onClick={() => setActiveTab('my_tasks')}
            className={`px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
              activeTab === 'my_tasks'
                ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                : 'text-[#706B62] hover:text-[#171614]'
            }`}
          >
            Mes Tâches ({tasks.length})
          </button>
          <button
            onClick={() => setActiveTab('service_pool')}
            className={`px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
              activeTab === 'service_pool'
                ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                : 'text-[#706B62] hover:text-[#171614]'
            }`}
          >
            Pool du Service (Non assignées)
          </button>
          <button
            onClick={() => setActiveTab('initiated')}
            className={`px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
              activeTab === 'initiated'
                ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                : 'text-[#706B62] hover:text-[#171614]'
            }`}
          >
            Dossiers Initiés
          </button>
          <button
            onClick={() => setActiveTab('completed')}
            className={`px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
              activeTab === 'completed'
                ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                : 'text-[#706B62] hover:text-[#171614]'
            }`}
          >
            Historique Clôturé
          </button>
        </div>

        {/* Search & Commission Filter */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-[#706B62]" />
            <input
              type="text"
              placeholder="Rechercher par réf ou intitulé…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] pl-8 pr-3 py-1 text-xs text-[#171614] placeholder-[#706B62] focus:outline-none focus:border-[#171614] w-48"
            />
          </div>

          <select
            aria-label="Filtrer par commission"
            value={commissionFilter}
            onChange={(e) => setCommissionFilter(e.target.value)}
            className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] px-2.5 py-1 text-xs text-[#171614] focus:outline-none focus:border-[#171614]"
          >
            <option value="all">Toutes Commissions</option>
            <option value="urbanisme">Urbanisme & Cadre de Vie</option>
            <option value="finances">Finances & Marchés</option>
            <option value="social">Solidarités CCAS</option>
            <option value="culture">Culture & Patrimoine</option>
            <option value="voirie">Travaux & CTM</option>
          </select>
        </div>
      </div>

      {/* Task List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="py-12 text-center text-[#706B62] text-xs">
            Chargement des tâches en cours…
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-12 text-center text-[#706B62] space-y-2">
            <CheckCircle2 size={36} className="mx-auto text-[#1E5A3B]" />
            <p className="text-sm font-medium text-[#171614]">Aucune tâche en attente dans cette boîte</p>
            <p className="text-xs text-[#706B62]">Toutes les instructions de votre service sont à jour.</p>
          </div>
        ) : (
          filteredTasks.map((task) => (
            <div
              key={task.id}
              className="bg-[#FCFBF8] hover:bg-[#ECE7DC]/40 border border-[#DDD7CB] rounded-[4px] p-3.5 transition flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
            >
              {/* Task Details */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB] font-mono font-bold">
                    {task.business_key || 'DOSSIER-MUNICIPAL'}
                  </span>
                  <span className="text-[11px] font-medium text-[#706B62]">
                    {task.workflow_name || 'Workflow Communal'}
                  </span>
                  <span className="text-[#DDD7CB]">•</span>
                  <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#F4F1EA] text-[#4D4942] border border-[#DDD7CB]">
                    Commission {task.assigned_commission || 'Générale'}
                  </span>

                  {/* Urgency SLA Badge */}
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#1E5A3B]/10 text-[#1E5A3B] border border-[#1E5A3B]/30 font-medium font-mono">
                    <Clock size={11} />
                    <span>SLA : 48h ouvrées</span>
                  </span>
                </div>

                <h3 className="text-sm font-medium text-[#171614] tracking-tight">{task.node_name}</h3>
                <p className="text-xs text-[#706B62]">
                  {task.instance_title || 'Instruction administrative pour la commune de Keravel-sur-Rive'}
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                {!task.assigned_user_id && (
                  <button
                    onClick={() => handleClaim(task)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] hover:bg-[#ECE7DC] text-xs font-medium transition cursor-pointer"
                  >
                    <HandMetal size={13} />
                    <span>Prendre en charge</span>
                  </button>
                )}

                <button
                  onClick={() => setExecutingTask(task)}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-[4px] bg-[#171614] hover:bg-[#2C2A26] text-[#FCFBF8] font-medium text-xs transition cursor-pointer"
                >
                  <Play size={13} />
                  <span>Traiter la tâche</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Task Execution Modal */}
      <MayorFlowTaskExecutionModal
        task={executingTask}
        onClose={() => setExecutingTask(null)}
        onCompleted={fetchTasks}
      />
    </div>
  );
}
