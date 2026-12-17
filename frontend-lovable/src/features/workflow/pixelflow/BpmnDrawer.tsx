import React, { useEffect } from 'react';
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
  useEffect(() => {
    if (!details) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [details, onClose]);

  if (!details) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end md:absolute md:inset-0 md:z-30 md:pointer-events-none">
      <button
        type="button"
        aria-label="Fermer le panneau d’étape"
        onClick={onClose}
        className="fixed inset-0 bg-[#171614]/45 md:hidden"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={details.title}
        className="relative z-10 w-full max-w-sm md:w-96 h-full bg-[#FCFBF8] md:pointer-events-auto border-l border-[#DDD7CB] shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 text-[#171614] font-sans"
      >
      {/* Header */}
      <div className="p-4 border-b border-[#DDD7CB] flex items-start justify-between bg-[#F4F1EA]">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#FCFBF8] text-[#171614] border border-[#DDD7CB]">
              {details.source === 'dossier' ? 'Étape du dossier' : 'Étape BPMN 2.0'}
            </span>
            <span className="text-[10px] font-mono font-bold text-[#706B62]">
              {details.sla}
            </span>
          </div>
          <h2 className="text-sm md:text-base font-bold text-[#171614] leading-snug">
            {details.title}
          </h2>
          <p className="text-xs text-[#706B62] mt-0.5 font-medium">
            {details.actor}
          </p>
        </div>
        <button
          type="button"
          aria-label="Fermer"
          onClick={onClose}
          className="p-1.5 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          title="Fermer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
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
          <p className="text-[#4D4942] leading-relaxed bg-[#F4F1EA] p-2.5 rounded-[3px] border border-[#DDD7CB] text-[11px]">
            {details.description}
          </p>
        </div>

        {/* Cerfa 13406*12 Documents */}
        {details.piecesCerfa.length > 0 && <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4D4942] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1E5A3B]" />
            Pièces Cerfa 13406*12 Requises
          </h3>
          <div className="space-y-1.5">
            {details.piecesCerfa.map((piece, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2 rounded-[3px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#4D4942] font-mono text-[11px]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#1E5A3B] shrink-0" />
                <span className="font-semibold text-[#171614]">{piece}</span>
              </div>
            ))}
          </div>
        </div>}

        {/* PLU Articles & Urbanisme */}
        {details.articlesPlu.length > 0 && <div className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4D4942] flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-[#945A14]" />
            Conformité PLU Keravel-sur-Rive & Législation
          </h3>
          <div className="space-y-1.5">
            {details.articlesPlu.map((art, idx) => (
              <div
                key={idx}
                className="p-2 rounded-[3px] bg-[#FAF6EE] border border-[#DDD7CB] text-[#945A14] text-[11px]"
              >
                {art}
              </div>
            ))}
          </div>
        </div>}

        {/* Cryptographic SHA-256 Seal (Full hash displayed) */}
        {details.sha256 && (
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#4D4942] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#171614]" />
              Empreinte d’exemple
            </h3>
            <div className="p-2.5 rounded-[3px] bg-[#F4F1EA] border border-[#DDD7CB] space-y-1.5">
              <p className="font-mono text-[10px] text-[#171614] break-all select-all bg-[#FFFFFF] p-2 rounded-[2px] border border-[#DDD7CB] font-bold">
                {details.sha256}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer : 1 unique bouton d'action */}
      {onOpenDecision && (
        <div className="p-3 border-t border-[#DDD7CB] bg-[#F4F1EA]">
          <Button
            size="sm"
            onClick={() => {
              onClose();
              onOpenDecision();
            }}
            className="w-full text-xs font-medium bg-[#171614] hover:bg-[#2C2A26] text-[#FCFBF8] rounded-[4px] shadow-none flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Ouvrir le dossier</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
      </div>
    </div>
  );
};
