import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Check,
  X,
  FileText,
  AlertCircle,
  Download,
  Lock,
  CheckSquare,
  Square,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { ValidationDossier } from './validationData';

export interface AnonymizationEntity {
  id: string;
  category: 'name' | 'address' | 'phone' | 'email' | 'cadastre' | 'bank' | 'social';
  label: string;
  originalValue: string;
  suggestedReplacement: string;
  categoryColor: string;
}

interface AnonymizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  dossier: ValidationDossier;
}

// Client-side deterministic detection regexes (matching backend src/travaux/anonymizer.py)
function detectEntitiesInText(text: string, applicant: string, address?: string): AnonymizationEntity[] {
  const detected: AnonymizationEntity[] = [];
  let counter = 1;

  // 1. Social / CCAS Sensitive first so it doesn't get captured as generic name
  const socialRegex = /(?:Famille\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+(?:\s*\([^)]*#\d+[^)]*\))?|Dossier\s+nominatif\s+confidentiel\s*#\d+|\bDossier\s+Anonymisé\s+Réf\s*#\d+|\bAide\s+Sociale\s+Réf\s*#\d+|#\d+)/gi;
  let socialMatch: RegExpExecArray | null;
  while ((socialMatch = socialRegex.exec(text)) !== null) {
    const val = socialMatch[0].trim();
    if (!detected.some((d) => d.originalValue.toLowerCase() === val.toLowerCase() || d.originalValue.toLowerCase().includes(val.toLowerCase()) || val.toLowerCase().includes(d.originalValue.toLowerCase()))) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'social',
        label: 'Dossier social / Données CCAS sensibles',
        originalValue: val,
        suggestedReplacement: '[DOSSIER SOCIAL OCCULTÉ RGPD]',
        categoryColor: 'bg-rose-50 text-rose-800 border-rose-200',
      });
    }
  }

  // 2. Applicant name if available and not already captured as social
  if (applicant && applicant.trim() && !applicant.toLowerCase().includes('commission')) {
    const isAlreadyCovered = detected.some(
      (d) =>
        d.originalValue.toLowerCase() === applicant.toLowerCase() ||
        applicant.toLowerCase().includes(d.originalValue.toLowerCase()) ||
        d.originalValue.toLowerCase().includes(applicant.toLowerCase())
    );
    if (!isAlreadyCovered) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'name',
        label: 'Identité du demandeur',
        originalValue: applicant,
        suggestedReplacement: '[NOM OCCULTÉ RGPD]',
        categoryColor: 'bg-rose-50 text-rose-800 border-rose-200',
      });
    }
  }

  // 3. Applicant address if available
  if (address && address.trim()) {
    detected.push({
      id: `entity-${counter++}`,
      category: 'address',
      label: 'Adresse privée',
      originalValue: address,
      suggestedReplacement: '[ADRESSE OCCULTÉE RGPD]',
      categoryColor: 'bg-amber-50 text-amber-900 border-amber-200',
    });
  }

  // 4. Regex for civil titles & names inside act text
  const nameRegex = /(?:M\.\s*(?:&|et)\s*Mme|M\.|Mme|Monsieur|Madame)\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+)+/gi;
  let match: RegExpExecArray | null;
  while ((match = nameRegex.exec(text)) !== null) {
    const val = match[0].trim();
    if (!detected.some((d) => d.originalValue.toLowerCase() === val.toLowerCase() || d.originalValue.toLowerCase().includes(val.toLowerCase()) || val.toLowerCase().includes(d.originalValue.toLowerCase()))) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'name',
        label: 'Identité de particulier',
        originalValue: val,
        suggestedReplacement: '[NOM OCCULTÉ RGPD]',
        categoryColor: 'bg-rose-50 text-rose-800 border-rose-200',
      });
    }
  }

  // 4. Cadastral parcels
  const cadastreRegex = /(?:parcelle\s+(?:cadastrée\s+)?section\s+[A-Z]{1,2}\s*(?:n°|numéro)?\s*\d+|section\s+[A-Z]{1,2}\s*n°\s*\d+)/gi;
  while ((match = cadastreRegex.exec(text)) !== null) {
    const val = match[0].trim();
    if (!detected.some((d) => d.originalValue.toLowerCase() === val.toLowerCase())) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'cadastre',
        label: 'Parcelle cadastrale nominative',
        originalValue: val,
        suggestedReplacement: '[PARCELLE OCCULTÉE RGPD]',
        categoryColor: 'bg-blue-50 text-blue-900 border-blue-200',
      });
    }
  }

  // 5. Emails
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gi;
  while ((match = emailRegex.exec(text)) !== null) {
    const val = match[0].trim();
    if (!detected.some((d) => d.originalValue.toLowerCase() === val.toLowerCase())) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'email',
        label: 'Courriel privé',
        originalValue: val,
        suggestedReplacement: '[COURRIEL OCCULTÉ RGPD]',
        categoryColor: 'bg-purple-50 text-purple-900 border-purple-200',
      });
    }
  }

  // 6. Phones
  const phoneRegex = /(?:(?:\+|00)33|0)[ \t]*[1-9](?:[ \t.-]*\d{2}){4}\b/g;
  while ((match = phoneRegex.exec(text)) !== null) {
    const val = match[0].trim();
    if (!detected.some((d) => d.originalValue === val)) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'phone',
        label: 'Téléphone personnel',
        originalValue: val,
        suggestedReplacement: '[TÉLÉPHONE OCCULTÉ RGPD]',
        categoryColor: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      });
    }
  }

  // 7. IBAN
  const ibanRegex = /\bFR\d{2}[ \t]?(?:\d{4}[ \t]?){5}\d{3}\b/gi;
  while ((match = ibanRegex.exec(text)) !== null) {
    const val = match[0].trim();
    if (!detected.some((d) => d.originalValue === val)) {
      detected.push({
        id: `entity-${counter++}`,
        category: 'bank',
        label: 'IBAN bancaire',
        originalValue: val,
        suggestedReplacement: '[IBAN OCCULTÉ RGPD]',
        categoryColor: 'bg-stone-100 text-stone-800 border-stone-300',
      });
    }
  }

  return detected;
}

export function AnonymizationModal({
  isOpen,
  onClose,
  dossier,
}: AnonymizationModalProps) {
  const isCCASLocked = Boolean(dossier.isConfidentialCCAS || dossier.commissionId === 'commission-2');
  const fullText = useMemo(() => {
    return `Vu la demande déposée par ${dossier.applicant}${
      dossier.applicantAddress ? `, demeurant ${dossier.applicantAddress}` : ''
    } ;\n\n${dossier.previewArticle}`;
  }, [dossier]);

  const initialEntities = useMemo(() => {
    return detectEntitiesInText(fullText, dossier.applicant, dossier.applicantAddress);
  }, [fullText, dossier.applicant, dossier.applicantAddress]);

  // Set of selected entity IDs (all checked by default)
  const [selectedEntityIds, setSelectedEntityIds] = useState<Set<string>>(() => {
    return new Set(initialEntities.map((e) => e.id));
  });

  // Re-sync if dossier changes
  React.useEffect(() => {
    setSelectedEntityIds(new Set(initialEntities.map((e) => e.id)));
  }, [initialEntities]);

  const toggleEntity = (id: string) => {
    setSelectedEntityIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedEntityIds(new Set(initialEntities.map((e) => e.id)));
  };

  const deselectAll = () => {
    setSelectedEntityIds(new Set());
  };

  // Compute live anonymized text
  const anonymizedText = useMemo(() => {
    let text = fullText;
    // Replace selected entities
    initialEntities.forEach((entity) => {
      if (selectedEntityIds.has(entity.id)) {
        // Safe regex escape
        const escaped = entity.originalValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reg = new RegExp(escaped, 'g');
        text = text.replace(reg, entity.suggestedReplacement);
      }
    });
    return text;
  }, [fullText, initialEntities, selectedEntityIds]);

  const copyPreview = async () => {
    if (isCCASLocked) return;
    try {
      await navigator.clipboard.writeText(anonymizedText);
      toast.success('Aperçu de recette copié.');
    } catch {
      toast.error('L’aperçu n’a pas pu être copié.');
    }
  };

  if (!isOpen) return null;

  if (isCCASLocked) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] p-6 max-w-md w-full shadow-lg space-y-4">
          <div className="flex items-center gap-2 text-[#A62A22]">
            <Lock size={18} />
            <h3 className="font-serif text-base font-normal m-0 text-[#171614]">Non publiable · Secret L.226-13</h3>
          </div>
          <p className="text-xs text-[#706B62] leading-relaxed m-0">
            Ce dossier relève de l’aide sociale / CCAS et est formellement couvert par le secret professionnel (art. L. 226-13 du Code Pénal). Conformément à la réglementation, aucune version publiable ne peut être diffusée.
          </p>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-[#171614] text-white text-xs font-medium rounded-[2px] hover:bg-[#2C2A26] cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rgpd-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#171614]/40 animate-in fade-in duration-150"
    >
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
        {/* Modal Header */}
        <div className="px-5 py-3 border-b border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-[#16379E]" />
            <h3 id="rgpd-modal-title" className="text-sm font-semibold text-[#171614]">
              Aperçu du masquage de données
            </h3>
            <span className="font-mono text-[10px] text-[#706B62] bg-[#FCFBF8] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
              {dossier.id}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la modale"
            className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body: 2 Columns Split Layout */}
        <div className="flex-1 overflow-hidden p-5 flex flex-col md:flex-row gap-5 min-h-0 bg-[#F4F1EA]">
          {/* Left Column (5 cols): Entities checklist */}
          <div className="w-full md:w-[260px] md:shrink-0 space-y-3 flex flex-col min-h-0 md:border-r md:border-[#DDD7CB] md:pr-4">
            <div className="flex items-center justify-between pb-1 border-b border-[#DDD7CB]">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#4D4942] flex items-center gap-1.5">
                <span>Mentions sensibles</span>
                <span className="font-mono text-[10px] text-[#171614] bg-[#ECE7DC] px-1.5 py-0.2 rounded-[2px]">
                  {selectedEntityIds.size} / {initialEntities.length}
                </span>
              </h4>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-[#16379E] hover:underline font-medium cursor-pointer"
                >
                  Tout cocher
                </button>
                <span className="text-[#DDD7CB]">·</span>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="text-[#706B62] hover:text-[#171614] hover:underline cursor-pointer"
                >
                  Tout décocher
                </button>
              </div>
            </div>

            <div className="space-y-2 overflow-y-auto pr-1 flex-1">
              {initialEntities.length === 0 ? (
                <div className="p-4 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-center text-xs text-[#706B62]">
                  Aucune mention sensible détectée dans cet acte.
                </div>
              ) : (
                initialEntities.map((entity) => {
                  const isChecked = selectedEntityIds.has(entity.id);
                  return (
                    <div
                      key={entity.id}
                      onClick={() => toggleEntity(entity.id)}
                      className={`p-3 rounded-[2px] border transition-all cursor-pointer select-none space-y-1.5 ${
                        isChecked
                          ? 'bg-[#FCFBF8] border-[#16379E] ring-1 ring-[#16379E]'
                          : 'bg-[#FCFBF8] border-[#DDD7CB] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleEntity(entity.id)}
                            className="w-3.5 h-3.5 rounded-[2px] text-[#16379E] border-[#DDD7CB] focus:ring-[#16379E] cursor-pointer"
                          />
                          <span
                            className="text-[9.5px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614]"
                          >
                            {entity.label}
                          </span>
                        </div>
                      </div>

                      <div className="pl-5 space-y-0.5 text-xs">
                        <p className="font-medium text-[#171614] leading-snug line-clamp-2">
                          « {entity.originalValue} »
                        </p>
                        <div className="flex items-center gap-1 text-[10px] text-[#706B62] font-mono">
                          <span>Remplacé par :</span>
                          <span className="font-medium text-[#1E5A3B] bg-[#FCFBF8] border border-[#DDD7CB] px-1 rounded-[2px]">
                            {entity.suggestedReplacement}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column (7 cols): Live Anonymized Letterhead Preview */}
          <div className="md:col-span-7 flex flex-col space-y-2 min-h-0">
            <div className="flex items-center justify-between pb-1 border-b border-[#DDD7CB]">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#4D4942] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#16379E]" />
                <span>Aperçu du texte masqué</span>
              </h4>
            </div>

            {/* Simulated Public Letterhead */}
            <div className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] p-4 sm:p-5 overflow-y-auto flex-1 font-sans space-y-3">
              <div className="text-center border-b border-[#DDD7CB] pb-3">
                <p className="text-[9.5px] font-semibold tracking-widest uppercase text-[#706B62]">
                  RÉPUBLIQUE FRANÇAISE
                </p>
                <h5 className="text-xs font-medium text-[#171614] mt-0.5">
                  VILLE DE KERAVEL-SUR-RIVE
                </h5>
                <p className="text-[9.5px] text-[#706B62]">
                  Exemple fictif de recette
                </p>
              </div>

              <div className="font-serif font-normal text-[#171614] text-xs">
                {dossier.title}
              </div>

              {/* Rendered Body with subtle redacted badges */}
              <div className="font-serif text-xs text-[#171614] leading-relaxed whitespace-pre-line space-y-2.5">
                {anonymizedText.split('\n\n').map((paragraph, idx) => {
                  return (
                    <p key={idx} className="leading-relaxed">
                      {paragraph.split(/(\[[A-ZÀ-ÖØ-öø-ÿ\s]+OCCULTÉ RGPD\])/g).map((chunk, cIdx) => {
                        if (chunk.startsWith('[') && chunk.endsWith('RGPD]')) {
                          return (
                            <span
                              key={cIdx}
                              className="font-mono text-[10px] font-medium bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB] px-1 py-0.5 rounded-[2px] mx-0.5 inline-flex items-center gap-1"
                              title="Mention occultée en application du RGPD et de l'Ordonnance 2021-1310"
                            >
                              <Lock className="w-2.5 h-2.5 text-[#706B62]" />
                              <span>{chunk}</span>
                            </span>
                          );
                        }
                        return <React.Fragment key={cIdx}>{chunk}</React.Fragment>;
                      })}
                    </p>
                  );
                })}
              </div>

            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-[#706B62] font-medium hidden sm:block">
            {selectedEntityIds.size} mention(s) masquée(s) dans l’aperçu.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] text-xs font-medium cursor-pointer transition-colors"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => void copyPreview()}
              className="px-4 py-2 rounded-[4px] bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 text-[#FCFBF8]" />
              <span>Copier l’aperçu de recette</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
