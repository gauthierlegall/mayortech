import React, { useMemo } from 'react';
import { X, QrCode, Printer, ExternalLink, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateQrMatrix, matrixToSvgPath } from './qrGenerator';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  actRef: string;
  actTitle: string;
}

export function QrCodeModal({ isOpen, onClose, actRef, actTitle }: QrCodeModalProps) {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const publicUrl = useMemo(() => {
    const origin = window.location.origin;
    return `${origin}/demo.html#/registre-public/${encodeURIComponent(actRef)}`;
  }, [actRef]);

  const { path, totalSize } = useMemo(() => {
    const matrix = generateQrMatrix(publicUrl);
    return matrixToSvgPath(matrix, 6);
  }, [publicUrl]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans"
      onClick={onClose}
    >
      <div 
        className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#16379E]" />
            <h2 className="text-sm font-serif font-medium text-[#171614]">QR code de recette</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body / Affiche officielle pour panneau d'affichage */}
        <div className="p-6 space-y-4 bg-[#F4F1EA]">
          <div className="p-5 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-center space-y-4">
            
            {/* Header officiel */}
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                Commune fictive de Keravel-sur-Rive
              </p>
              <h3 className="text-sm font-serif font-medium text-[#171614] mt-1">
                Exemple d’avis
              </h3>
            </div>

            {/* Acte info */}
            <div className="py-2 border-y border-[#DDD7CB] text-left space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-[#706B62]">Réf. Acte :</span>
                <span className="font-mono text-xs font-semibold text-[#171614]">{actRef}</span>
              </div>
              <p className="text-xs font-serif text-[#171614] line-clamp-2">
                {actTitle}
              </p>
            </div>

            {/* Vector SVG QR Code */}
            <div className="flex flex-col items-center justify-center p-3 bg-[#FCFBF8] rounded-[2px] border border-[#DDD7CB] inline-block mx-auto">
              <svg
                width={totalSize}
                height={totalSize}
                viewBox={`0 0 ${totalSize} ${totalSize}`}
                className="max-w-[180px] max-h-[180px] w-full h-auto"
                shapeRendering="crispEdges"
              >
                <rect width={totalSize} height={totalSize} fill="#FFFFFF" />
                <path d={path} fill="#171614" />
              </svg>
              <p className="text-[10px] font-mono text-[#706B62] mt-2">
                Lien vers le registre de recette
              </p>
            </div>

            {/* Public URL */}
            <div className="text-[11px] text-[#4D4942] bg-[#FCFBF8] p-2 rounded-[2px] border border-[#DDD7CB] break-all">
              <a 
                href={publicUrl}
                target="_blank" 
                rel="noreferrer"
                className="text-[#16379E] hover:underline font-mono text-[10px] flex items-center justify-center gap-1"
              >
                <span>{publicUrl}</span>
                <ExternalLink size={12} className="shrink-0" />
              </a>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[10px] text-[#706B62]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1E5A3B]" />
              <span>Simulation locale</span>
            </div>
          </div>
        </div>

        {/* Footer : Exactly 1 Primary Full Button */}
        <div className="px-6 py-3.5 bg-[#FCFBF8] border-t border-[#DDD7CB] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#4D4942] hover:text-[#171614] px-3 py-1.5 rounded-[2px] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          >
            Fermer
          </button>
          <Button
            type="button"
            onClick={handlePrint}
            className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px] flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimer l’exemple</span>
          </Button>
        </div>

      </div>
    </div>
  );
}
