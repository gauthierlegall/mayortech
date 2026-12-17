import React, { useState, useEffect } from 'react';
import {
  X,
  Layers,
  Send,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ValidationDossier } from './validationData';
import { useOrganizationModules } from '@/features/workspace/organization-modules-context';
import { useWorkspace } from '../../workspace/context';
import { workflowPresentation } from '../workflow-presentation.mjs';
import { 
  ACT_TEMPLATES, 
  renderTemplateText, 
  evaluateFinancialThreshold,
  ActTemplate 
} from './actTemplates';

interface MayorValidationLaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunch: (newDossier: ValidationDossier) => void;
  initialData?: {
    title?: string;
    applicant?: string;
    fileName?: string;
    priority?: 'normal' | 'urgent';
    circuitType?: 'arrete' | 'permis' | 'marche' | 'deliberation';
    variables?: Record<string, string>;
  };
}

export function MayorValidationLaunchModal({ isOpen, onClose, onLaunch, initialData }: MayorValidationLaunchModalProps) {
  const { hasModule } = useOrganizationModules();
  const {session, bootstrap} = useWorkspace();
  const canSimulate = workflowPresentation(session, bootstrap?.access) === 'simulation';

  const allCircuits = [
    { id: 'arrete', label: 'Arrêté de Voirie', module: 'travaux_terrain' },
    { id: 'permis', label: 'Permis Construire', module: 'urbanisme_ads' },
    { id: 'marche', label: 'Marché Public', module: 'finances_m57' },
    { id: 'deliberation', label: 'Délibération M57', module: 'conseil_seances' },
  ];

  const circuitsToDisplay = allCircuits.filter(c => !c.module || hasModule(c.module));
  const activeCircuits = circuitsToDisplay.length > 0 ? circuitsToDisplay : [
    { id: 'arrete', label: 'Circuit Standard', module: '' }
  ];

  const [circuitType, setCircuitType] = useState<'arrete' | 'permis' | 'marche' | 'deliberation'>(() => {
    return initialData?.circuitType || (activeCircuits[0]?.id as any) || 'arrete';
  });

  const [title, setTitle] = useState(initialData?.title || '');
  const [applicant, setApplicant] = useState(initialData?.applicant || '');
  const [priority, setPriority] = useState<'normal' | 'urgent'>(initialData?.priority || 'normal');

  // Template variables state
  const currentTemplate: ActTemplate = ACT_TEMPLATES[circuitType] || ACT_TEMPLATES.arrete;
  const [variables, setVariables] = useState<Record<string, string>>(() => {
    const initVars: Record<string, string> = {};
    currentTemplate.variables.forEach(v => {
      initVars[v.key] = v.defaultValue;
    });
    return { ...initVars, ...(initialData?.variables || {}) };
  });

  // Re-sync variables when circuitType changes
  useEffect(() => {
    const tmpl = ACT_TEMPLATES[circuitType] || ACT_TEMPLATES.arrete;
    const nextVars: Record<string, string> = {};
    tmpl.variables.forEach(v => {
      nextVars[v.key] = v.defaultValue;
    });
    if (initialData?.variables) {
      Object.assign(nextVars, initialData.variables);
    }
    setVariables(nextVars);

    // Auto title if empty or default
    if (!initialData?.title) {
      if (circuitType === 'arrete') setTitle('Arrêté municipal · Travaux voirie Rue des Roseaux');
      if (circuitType === 'permis') setTitle('Permis de Construire · Extension Les Hauts-du-Pont');
      if (circuitType === 'marche') setTitle('Attribution Marché Public · Restauration des Ajoncs');
      if (circuitType === 'deliberation') setTitle('Délibération budgétaire M57 · Affectation du résultat');
    }
    if (!initialData?.applicant) {
      if (circuitType === 'arrete') setApplicant('Entreprise Ouest Réseaux · Keravel-sur-Rive');
      if (circuitType === 'permis') setApplicant('M. & Mme Émile Sorel');
      if (circuitType === 'marche') setApplicant('SAS Ouest Charpentes & Énergie · Mont-des-Rives');
      if (circuitType === 'deliberation') setApplicant('Direction des Finances');
    }
  }, [circuitType]);

  // Keep title/applicant synced if passed in initialData
  useEffect(() => {
    if (initialData?.title) setTitle(initialData.title);
    if (initialData?.applicant) setApplicant(initialData.applicant);
    if (initialData?.priority) setPriority(initialData.priority);
    if (initialData?.circuitType) setCircuitType(initialData.circuitType);
  }, [initialData]);

  if (!isOpen || !canSimulate) return null;

  // Financial Threshold Evaluation
  const amountHtValue = variables.montant_ht ? parseFloat(variables.montant_ht.replace(/\s/g, '')) : undefined;
  const thresholdEval = evaluateFinancialThreshold(circuitType, amountHtValue);

  // Rendered preview text
  const renderedActeText = renderTemplateText(currentTemplate.bodyTemplate, variables);

  const handleVariableChange = (key: string, val: string) => {
    setVariables(prev => {
      const updated = { ...prev, [key]: val };
      if (key === 'demandeur' || key === 'titulaire') {
        setApplicant(val);
      }
      return updated;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const circuitLabels: Record<string, string> = {
      arrete: 'Arrêté de Voirie & Police',
      permis: 'Permis de Construire (ADS)',
      marche: 'Marché Public (CAO)',
      deliberation: 'Délibération du Conseil',
      standard: 'Circuit de Validation Standard',
    };

    const newDossierId = `SIM-${crypto.randomUUID()}`;
    const effectiveApplicant = (variables.demandeur || variables.titulaire || applicant || 'Collectivité de Keravel-sur-Rive').trim();

    const newDossier: ValidationDossier = {
      id: newDossierId,
      title: title.trim(),
      circuitType,
      circuitLabel: circuitLabels[circuitType] || 'Arrêté Municipal',
      applicant: effectiveApplicant,
      applicantAddress: 'Mairie de Keravel-sur-Rive',
      createdAt: 'Aujourd’hui à l’instant',
      slaDeadline: priority === 'urgent' ? 'Sous 24h' : 'Sous 72h',
      slaStatus: priority === 'urgent' ? 'warning' : 'ok',
      priority,
      currentStepIndex: 0, // Starts at Agent
      status: 'pending',
      steps: [
        {
          id: 'step-agent',
          label: 'Agent instructeur',
          role: 'Instructeur Référent',
          actor: 'Maël Rivaz',
          status: 'active',
        },
        {
          id: 'step-ctm',
          label: 'Chef Services Techniques',
          role: 'Responsable CTM & Bâtiments',
          actor: 'Émile Varenne',
          status: 'upcoming',
        },
        {
          id: 'step-dgs',
          label: 'Direction Générale (DGS)',
          role: 'Contrôle Légalité',
          actor: 'Nora Delvaux (DGS)',
          status: 'upcoming',
        },
        {
          id: 'step-maire',
          label: 'Maire de Keravel-sur-Rive',
          role: 'Signature Arrêté',
          actor: 'Camille Rivel (Maire)',
          status: 'upcoming',
        },
      ],
      documents: [],
      auditTrail: [
        {
          timestamp: 'Aujourd’hui · À l’instant',
          author: 'Initiateur du circuit',
          role: 'Agent de saisie',
          action: 'depot',
          stepName: 'Création du circuit',
          comment: `Création d’un exemple temporaire pour « ${title.trim()} ». Modèle : ${currentTemplate.title}.`,
        },
      ],
      previewArticle: renderedActeText,
    };

    // Attach financial / delegation details
    (newDossier as any).amountHt = amountHtValue;
    (newDossier as any).delegationRuleApplied = thresholdEval.ruleLabel;
    (newDossier as any).templateVariables = variables;

    onLaunch(newDossier);
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Lancer un circuit de validation" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <form onSubmit={handleSubmit} className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
        {/* Header : sobre sur 1 ligne */}
        <div className="px-5 py-3.5 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614] flex items-center justify-center font-medium">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-serif font-medium text-[#171614] leading-snug">
                Nouveau circuit de validation
              </h2>
              <p className="text-[11px] text-[#706B62] font-medium">
                Keravel-sur-Rive · Simulation locale
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Formulaire unique */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs bg-[#F4F1EA]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
                Modèle d’acte
              </span>
              <select
                aria-label="Modèle d’acte"
                value={circuitType}
                onChange={(e) => setCircuitType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614] font-medium text-xs focus:outline-none focus:border-[#171614]"
              >
                {activeCircuits.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-[#171614] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={priority === 'urgent'}
                  onChange={(e) => setPriority(e.target.checked ? 'urgent' : 'normal')}
                  className="accent-[#171614] rounded-[2px]"
                />
                <span>Traitement urgent (délai 24h)</span>
              </label>
            </div>
          </div>

          <label className="space-y-1 block">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
              Titre officiel pour le parapheur
            </span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Arrêté municipal..."
              className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614] font-medium text-xs focus:outline-none focus:border-[#171614]"
            />
          </label>

          {currentTemplate.variables.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#DDD7CB]">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
                Champs du modèle · {currentTemplate.title}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {currentTemplate.variables.map((variable) => (
                  <label key={variable.key} className="space-y-1 block">
                    <span className="text-[11px] font-medium text-[#4D4942] block">
                      {variable.label}
                    </span>
                    <input
                      type={variable.type === 'number' ? 'number' : 'text'}
                      value={variables[variable.key] || ''}
                      onChange={(e) => handleVariableChange(variable.key, e.target.value)}
                      placeholder={variable.placeholder}
                      className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614] text-xs focus:outline-none focus:border-[#171614]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          <details className="rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] group">
            <summary className="px-3.5 py-2.5 cursor-pointer flex items-center justify-between text-xs font-medium text-[#171614] hover:bg-[#ECE7DC]/60 select-none">
              <span>Aperçu de l’acte et des 4 étapes</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#706B62] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="p-3.5 pt-2 border-t border-[#DDD7CB] space-y-3 bg-[#F4F1EA]">
              {currentTemplate.hasFinancialThreshold && (
                <div className="p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[11px]">
                  <span className="font-medium text-[#171614]">Délégation juridique : </span>
                  <span className={`font-mono ${thresholdEval.isOverThreshold ? 'text-[#945A14] font-semibold' : 'text-[#4D4942]'}`}>
                    {thresholdEval.ruleLabel}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { stepNum: '1 · DÉPÔT', delay: '< 2h', role: 'Instructeur · Maël Rivaz' },
                  { stepNum: '2 · CTM', delay: '48h', role: 'Chef CTM · Émile Varenne' },
                  { stepNum: '3 · DGS', delay: '24h', role: 'Légalité · Nora Delvaux' },
                  { stepNum: '4 · MAIRE', delay: '48h', role: 'Signature · Camille Rivel' },
                ].map((item) => (
                  <div key={item.stepNum} className="p-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] space-y-0.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[#171614] font-semibold">{item.stepNum}</span>
                      <span className="text-[#706B62]">{item.delay}</span>
                    </div>
                    <p className="text-[10.5px] text-[#4D4942] truncate">{item.role}</p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] font-serif text-[#171614] space-y-2">
                <div className="text-center border-b border-[#DDD7CB] pb-1.5 font-sans">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-[#706B62]">RÉPUBLIQUE FRANÇAISE · VILLE DE KERAVEL-SUR-RIVE</p>
                </div>
                <div className="text-[12px] leading-relaxed whitespace-pre-wrap font-serif text-[#171614] max-h-48 overflow-y-auto py-1">
                  {renderedActeText}
                </div>
              </div>
            </div>
          </details>
        </div>

        {/* Footer sobre : Annuler + 1 bouton primaire */}
        <div className="px-5 py-3 bg-[#FCFBF8] border-t border-[#DDD7CB] flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="text-xs font-medium text-[#4D4942] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[4px] cursor-pointer"
          >
            Annuler
          </Button>
          <Button
            type="submit"
            className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px] flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Lancer le circuit</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
