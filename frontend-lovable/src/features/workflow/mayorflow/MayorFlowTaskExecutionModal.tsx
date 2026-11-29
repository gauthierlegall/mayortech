import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, AlertTriangle, FileText, Upload, ShieldCheck, ArrowRight, CornerDownRight } from 'lucide-react';
import { toast } from 'sonner';

interface MayorFlowTaskExecutionModalProps {
  task: any | null;
  onClose: () => void;
  onCompleted: () => void;
}

export function MayorFlowTaskExecutionModal({ task, onClose, onCompleted }: MayorFlowTaskExecutionModalProps) {
  if (!task) return null;

  const [decision, setDecision] = useState<string>('approve');
  const [comment, setComment] = useState<string>('');
  const [piecesCompletes, setPiecesCompletes] = useState<boolean>(true);
  const [montantHt, setMontantHt] = useState<string>('35000');
  const [certified, setCertified] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [formSchema, setFormSchema] = useState<any | null>(null);

  useEffect(() => {
    // Load custom dynamic JSON Schema if available
    const fetchForm = async () => {
      try {
        const res = await fetch(`/api/v1/workflows/definitions/${task.definition_id || 'urbanisme_ads'}/form/${task.node_id}`);
        if (res.ok) {
          const data = await res.json();
          setFormSchema(data.schema);
        }
      } catch (e) {
        // Fallback to default form
      }
    };
    fetchForm();
  }, [task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certified) {
      toast.error('Veuillez certifier sur l’honneur l’exactitude de l’instruction.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        form_data: {
          decision,
          comment,
          pieces_completes: piecesCompletes,
          montant_ht: parseFloat(montantHt) || 0,
          instructeur_certifie: true,
          date_visa: new Date().toISOString(),
        },
      };
      const res = await fetch(`/api/v1/workflows/tasks/${task.id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Erreur lors de la validation.');
      }
      toast.success('Tâche validée avec succès ! Le jeton a progressé vers l’étape suivante.');
      onCompleted();
      onClose();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 backdrop-blur-xs font-sans">
      <div className="relative w-full max-w-4xl bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DDD7CB] bg-[#F4F1EA]">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] text-[#171614]">
              <FileText size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider">
                  MayorFlow Play — Instruction Régalienne
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB] font-mono font-bold">
                  {task.business_key || 'DOSSIER-MUNICIPAL'}
                </span>
              </div>
              <h3 className="font-serif text-base text-[#171614] tracking-tight">{task.node_name}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] rounded-[2px] transition cursor-pointer"
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content: Split Panel */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          {/* Left Panel: Process Breadcrumb & Context */}
          <div className="md:col-span-5 bg-slate-50/80 border-r border-slate-200 p-5 overflow-y-auto space-y-5 text-xs text-slate-600">
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                Workflow Associé
              </span>
              <span className="font-bold text-slate-900 block text-sm">
                {task.workflow_name || 'Instruction Permis de Construire'}
              </span>
              <span className="text-slate-500 block text-[11px] mt-0.5">
                {task.instance_title || 'Demande initiale de réhabilitation'}
              </span>
            </div>

            {/* Stepper Breadcrumb */}
            <div className="space-y-3 pt-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Chaîne d'Instruction & Étapes
              </span>
              <div className="space-y-2 border-l-2 border-slate-200 ml-2 pl-3">
                <div className="flex items-center gap-2 text-emerald-600 font-medium">
                  <CheckCircle2 size={14} />
                  <span>Dépôt usager guichet</span>
                </div>
                <div className="flex items-center gap-2 text-blue-700 font-bold bg-blue-50 p-1.5 rounded border border-blue-200 -ml-2">
                  <ArrowRight size={14} className="shrink-0" />
                  <span>{task.node_name} (Étape Active)</span>
                </div>
                <div className="flex items-center gap-2 text-slate-400">
                  <span className="w-3.5 h-3.5 rounded-full border border-slate-300 flex items-center justify-center text-[8px]">
                    3
                  </span>
                  <span>Passerelle Décisionnelle & Arbitrage</span>
                </div>
                <div className="flex items-center gap-2 text-slate-400">
                  <span className="w-3.5 h-3.5 rounded-full border border-slate-300 flex items-center justify-center text-[8px]">
                    4
                  </span>
                  <span>Scellement SHA-256 & Notification</span>
                </div>
              </div>
            </div>

            {/* SLA Alert */}
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-amber-700 font-bold text-[11px]">
                <AlertTriangle size={13} />
                <span>Délai Légal d'Instruction (SLA)</span>
              </div>
              <p className="text-[11px] text-amber-800">
                Échéance réglementaire : 48h ouvrées. Au-delà, escalade automatique à la Direction Générale des Services (DGS).
              </p>
            </div>
          </div>

          {/* Right Panel: Dynamic Form */}
          <form onSubmit={handleSubmit} className="md:col-span-7 p-6 overflow-y-auto space-y-4 text-xs">
            {/* Decision Select */}
            <div className="space-y-1.5">
              <label htmlFor="modal-decision-regalienne" className="font-semibold text-slate-700 block">
                Décision d'Instruction Régalienne <span className="text-rose-500">*</span>
              </label>
              <select
                id="modal-decision-regalienne"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-sans"
              >
                <option value="approve">Approuver / Émettre avis favorable</option>
                <option value="request_info">Demande de pièces complémentaires (suspend les délais)</option>
                <option value="reject">Rejeter le dossier pour non-conformité</option>
              </select>
            </div>

            {/* Checkboxes / Conditional inputs */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-[#F4F1EA] border border-[#DDD7CB] rounded-[2px]">
              <label className="flex items-center gap-2 text-[#171614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={piecesCompletes}
                  onChange={(e) => setPiecesCompletes(e.target.checked)}
                  className="rounded-[2px] border-[#DDD7CB] accent-[#171614]"
                />
                <span className="font-medium">Pièces 100% complètes</span>
              </label>

              <div className="space-y-1">
                <label htmlFor="modal-montant-estime" className="text-[10px] text-[#706B62] uppercase tracking-wider block font-mono">
                  Montant Estimé (€ HT)
                </label>
                <input
                  id="modal-montant-estime"
                  type="number"
                  value={montantHt}
                  onChange={(e) => setMontantHt(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] px-2.5 py-1 text-slate-900 font-mono text-xs focus:outline-none focus:border-[#171614]"
                />
              </div>
            </div>

            {/* Observations Textarea */}
            <div className="space-y-1.5">
              <label htmlFor="modal-motivations-visa" className="font-medium text-[#171614] block text-xs">
                Motivations administratives & Prescriptions techniques
              </label>
              <textarea
                id="modal-motivations-visa"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Renseignez les motifs réglementaires du visa ou les pièces manquantes requises..."
                className="w-full bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] p-2.5 text-xs text-[#171614] placeholder-[#706B62] focus:outline-none focus:border-[#171614] font-sans resize-none"
              />
            </div>

            {/* File Upload mock */}
            <div className="border border-dashed border-[#DDD7CB] rounded-[2px] p-3 text-center bg-[#F4F1EA]/50 hover:bg-[#ECE7DC]/40 transition cursor-pointer">
              <Upload size={18} className="mx-auto text-[#706B62] mb-1" />
              <span className="text-[11px] text-[#171614] block font-medium">
                Joindre un rapport d'instruction ou arrêté complémentaire (PDF)
              </span>
              <span className="text-[9px] text-[#706B62] block font-mono">Format PDF/A certifié jusqu'à 50 Mo</span>
            </div>

            {/* Honor Certification */}
            <div className="p-3 bg-[#1E5A3B]/5 border border-[#1E5A3B]/20 rounded-[2px]">
              <label className="flex items-start gap-2.5 text-[#171614] cursor-pointer">
                <input
                  type="checkbox"
                  checked={certified}
                  onChange={(e) => setCertified(e.target.checked)}
                  className="mt-0.5 rounded-[2px] border-[#1E5A3B]/30 accent-[#1E5A3B]"
                />
                <span className="text-[11px] leading-relaxed text-[#4D4942]">
                  Je certifie en qualité d'instructeur habilité de la Ville de Keravel-sur-Rive
                  l'exactitude des éléments visés et autorise le scellement cryptographique SHA-256 de cet acte.
                </span>
              </label>
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DDD7CB]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] hover:bg-[#ECE7DC] transition font-medium text-xs cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || !certified}
                className="flex items-center gap-1.5 px-5 py-2 rounded-[4px] bg-[#171614] hover:bg-[#2C2A26] text-[#FCFBF8] font-medium transition text-xs shadow-none disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span>{submitting ? 'Validation…' : 'Valider & Sceller la Tâche'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
