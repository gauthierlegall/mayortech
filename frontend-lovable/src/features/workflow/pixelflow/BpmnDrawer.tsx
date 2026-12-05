import React from 'react';
import { 
  X, 
  FileText, 
  ShieldCheck, 
  Building2, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  ExternalLink,
  Hash,
  Send,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface BpmnDrawerDetails {
  id: string;
  title: string;
  actor: string;
  sla: string;
  description: string;
  piecesCerfa: string[];
  articlesPlu: string[];
  sha256?: string;
  status: 'valid' | 'pending' | 'rejected' | 'warning';
  source?: 'dossier';
}

interface BpmnDrawerProps {
  details: BpmnDrawerDetails | null;
  onClose: () => void;
  onOpenDecision?: () => void;
}

export const BpmnDrawer: React.FC<BpmnDrawerProps> = ({ details, onClose, onOpenDecision }) => {
  if (!details) return null;

  return (
    <div className="fixed top-[72px] bottom-0 right-0 w-84 max-w-full md:w-96 bg-white border-l border-slate-200 shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200 text-slate-900 font-sans">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 flex items-start justify-between bg-slate-50/70">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              {details.source === 'dossier' ? 'Étape du dossier' : 'Étape BPMN 2.0'}
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-500">
              {details.sla}
            </span>
          </div>
          <h2 className="text-sm md:text-base font-bold text-slate-900 leading-snug">
            {details.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {details.actor}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          title="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">

        {/* Description */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-[#171614]" />
            {details.source === 'dossier' ? 'Observation' : 'Description métier et légale'}
          </h3>
          <p className="text-slate-700 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-[11px]">
            {details.description}
          </p>
        </div>

        {/* Cerfa 13406*12 Documents */}
        {details.piecesCerfa.length > 0 && <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Pièces Cerfa 13406*12 Requises
          </h3>
          <div className="space-y-1.5">
            {details.piecesCerfa.map((piece, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200/70 text-slate-700 font-mono text-[11px]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="font-semibold text-slate-900">{piece}</span>
              </div>
            ))}
          </div>
        </div>}

        {/* PLU Articles & Urbanisme */}
        {details.articlesPlu.length > 0 && <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            Conformité PLU Keravel-sur-Rive & Législation
          </h3>
          <div className="space-y-1.5">
            {details.articlesPlu.map((art, idx) => (
              <div
                key={idx}
                className="p-2 rounded-lg bg-amber-50/50 border border-amber-200/80 text-amber-900 text-[11px]"
              >
                {art}
              </div>
            ))}
          </div>
        </div>}

        {/* Cryptographic SHA-256 Seal (Full hash displayed) */}
        {details.sha256 && (
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              Empreinte d’exemple
            </h3>
            <div className="p-2.5 rounded-lg bg-indigo-50/60 border border-indigo-200/80 space-y-1.5">
              <p className="font-mono text-[10px] text-indigo-950 break-all select-all bg-white p-2 rounded border border-indigo-200 shadow-2xs font-bold">
                {details.sha256}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-[#DDD7CB] bg-[#F4F1EA] flex items-center gap-2">
        <Button
          size="sm"
          onClick={() => {
            onClose();
            if (onOpenDecision) onOpenDecision();
          }}
          className="flex-1 text-xs font-medium bg-[#171614] hover:bg-[#2C2A26] text-[#FCFBF8] rounded-[4px] shadow-none flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>Revenir au dossier d’exemple</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onClose}
          className="text-xs font-medium text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[4px] px-3 cursor-pointer"
        >
          Fermer
        </Button>
      </div>
    </div>
  );
};
