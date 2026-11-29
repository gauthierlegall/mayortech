import React from 'react';
import { X, Command } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shortcuts = [
    { key: 'J', label: 'Dossier suivant dans la file' },
    { key: 'K', label: 'Dossier précédent dans la file' },
    { key: 'Ctrl + ↵', label: 'Valider et signer l’acte (avec confirmation)' },
    { key: 'R', label: 'Renvoyer pour correction (focus sur le motif)' },
    { key: 'P', label: 'Basculer l’affichage des pièces jointes' },
    { key: '?', label: 'Ouvrir cet aide-mémoire des raccourcis' },
    { key: 'Esc', label: 'Fermer les modales et tiroirs actifs' },
  ];

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans"
      onClick={onClose}
    >
      <div 
        className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
          <div className="flex items-center gap-2">
            <Command className="w-4 h-4 text-[#16379E]" />
            <h2 className="text-sm font-serif font-medium text-[#171614]">Raccourcis clavier parapheur</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors"
            title="Fermer (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcuts list */}
        <div className="p-5 divide-y divide-[#DDD7CB] text-xs">
          {shortcuts.map((sc) => (
            <div key={sc.key} className="py-2.5 flex items-center justify-between first:pt-0 last:pb-0">
              <span className="text-[#4D4942] font-medium">{sc.label}</span>
              <kbd className="px-2 py-0.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] font-mono text-[11px] font-semibold text-[#171614]">
                {sc.key}
              </kbd>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-[#FCFBF8] border-t border-[#DDD7CB] text-right">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#4D4942] hover:text-[#171614] px-3 py-1 rounded-[2px] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
