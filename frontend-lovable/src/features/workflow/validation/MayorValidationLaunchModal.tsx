import React, { useState, useEffect } from 'react';
import { 
  X, 
  FileText, 
  Building2, 
  Layers, 
  ShieldCheck,
  Send,
  Info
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
    { id: 'arrete', label: 'Arrêté de Voirie', icon: Building2, module: 'travaux_terrain' },
    { id: 'permis', label: 'Permis Construire', icon: FileText, module: 'urbanisme_ads' },
    { id: 'marche', label: 'Marché Public', icon: ShieldCheck, module: 'finances_m57' },
    { id: 'deliberation', label: 'Délibération M57', icon: Layers, module: 'conseil_seances' },
  ];

  const circuitsToDisplay = allCircuits.filter(c => !c.module || hasModule(c.module));
  const activeCircuits = circuitsToDisplay.length > 0 ? circuitsToDisplay : [
    { id: 'arrete', label: 'Circuit Standard', icon: Layers, module: '' }
  ];

  const [circuitType, setCircuitType] = useState<'arrete' | 'permis' | 'marche' | 'deliberation'>(() => {
    return initialData?.circuitType || (activeCircuits[0]?.id as any) || 'arrete';
  });

  const [title, setTitle] = useState(initialData?.title || '');
  const [applicant, setApplicant] = useState(initialData?.applicant || '');
  const [priority, setPriority] = useState<'normal' | 'urgent'>(initialData?.priority || 'normal');
  const [step, setStep] = useState<1 | 2>(1);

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
      if (circuitType === 'arrete') setTitle('Arrêté municipal · Travaux voirie Rue de des Roseaux');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
        
        {/* Header : Sobre 1 ligne avec indicateur d'étape */}
        <div className="px-5 py-3.5 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614] flex items-center justify-center font-medium">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-sm font-serif font-medium text-[#171614] leading-snug">
                {step === 1 ? 'Nouveau circuit · Étape 1/2 : Paramètres de l’acte' : 'Nouveau circuit · Étape 2/2 : Aperçu & Délégation'}
              </h2>
              <p className="text-[11px] text-[#706B62] font-medium">
                Keravel-sur-Rive · Simulation locale
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Wizard Body */}
        {step === 1 ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs bg-[#F4F1EA]">
            {/* 1. Modèle d'acte officiel */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                1. Modèle d'acte officiel
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {activeCircuits.map((c) => {
                  const isSelected = circuitType === c.id;
                  const Icon = c.icon;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => setCircuitType(c.id as any)}
                      className={`p-2.5 rounded-[2px] border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#171614] bg-[#FFFFFF] text-[#171614] ring-1 ring-[#171614] font-semibold'
                          : 'border-[#DDD7CB] bg-[#FCFBF8] hover:border-[#BFB7A8] text-[#4D4942]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1.5 ${isSelected ? 'text-[#16379E]' : 'text-[#706B62]'}`} />
                      <span className="text-[11px] leading-tight">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Titre officiel */}
            <div className="space-y-1 pt-1">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                2. Titre officiel pour le parapheur
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Arrêté municipal..."
                className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614] font-medium text-xs focus:outline-none focus:border-[#171614]"
              />
            </div>

            {/* 3. Priorité */}
            <div className="space-y-1 pt-1">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                3. Priorité d'instruction
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPriority('normal')}
                  className={`flex-1 py-2 px-3 rounded-[2px] border text-center font-medium transition-all cursor-pointer ${
                    priority === 'normal'
                      ? 'border-[#171614] bg-[#171614] text-[#FCFBF8]'
                      : 'border-[#DDD7CB] bg-[#FCFBF8] text-[#4D4942] hover:bg-[#ECE7DC]'
                  }`}
                >
                  Standard (72h)
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('urgent')}
                  className={`flex-1 py-2 px-3 rounded-[2px] border text-center font-medium transition-all cursor-pointer ${
                    priority === 'urgent'
                      ? 'border-[#945A14] bg-[#945A14] text-[#FCFBF8]'
                      : 'border-[#DDD7CB] bg-[#FCFBF8] text-[#4D4942] hover:bg-[#ECE7DC]'
                  }`}
                >
                  Urgent (24h)
                </button>
              </div>
            </div>

            {/* 4. Variables clés du gabarit */}
            {currentTemplate.variables.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-[#DDD7CB]">
                <label className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                  4. Variables de l'acte · {currentTemplate.title}
                </label>
                <div className="space-y-2.5">
                  {currentTemplate.variables.map((variable) => (
                    <div key={variable.key} className="space-y-1">
                      <label className="text-[11px] font-medium text-[#4D4942]">
                        {variable.label}
                      </label>
                      <input
                        type={variable.type === 'number' ? 'number' : 'text'}
                        value={variables[variable.key] || ''}
                        onChange={(e) => handleVariableChange(variable.key, e.target.value)}
                        placeholder={variable.placeholder}
                        className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614] text-xs focus:outline-none focus:border-[#171614]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs bg-[#F4F1EA]">
            {/* Notification de règle de délégation */}
            {currentTemplate.hasFinancialThreshold && (
              <div className="p-3 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] flex items-start gap-2.5 text-xs">
                <Info className="w-4 h-4 text-[#706B62] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-medium text-[#171614]">
                    Règle de délégation juridique :
                  </p>
                  <p className={`font-mono text-[11px] ${thresholdEval.isOverThreshold ? 'text-[#945A14] font-semibold' : 'text-[#706B62]'}`}>
                    {thresholdEval.ruleLabel}
                  </p>
                </div>
              </div>
            )}

            {/* Circuit prévisionnel de visas */}
            <div className="space-y-2">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                Circuit de visas réglementaires prévisionnel
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#16379E] font-semibold">1 · DÉPÔT</span>
                    <span className="text-[10px] text-[#706B62] font-mono">&lt; 2h</span>
                  </div>
                  <p className="text-xs font-medium text-[#171614]">Instructeur</p>
                  <p className="text-[10px] text-[#706B62]">Maël Rivaz</p>
                </div>
                <div className="p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#059669] font-semibold">2 · CTM</span>
                    <span className="text-[10px] text-[#706B62] font-mono">48h</span>
                  </div>
                  <p className="text-xs font-medium text-[#171614]">Chef CTM</p>
                  <p className="text-[10px] text-[#706B62]">Émile Varenne</p>
                </div>
                <div className="p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#D97706] font-semibold">3 · DGS</span>
                    <span className="text-[10px] text-[#706B62] font-mono">24h</span>
                  </div>
                  <p className="text-xs font-medium text-[#171614]">Légalité DGS</p>
                  <p className="text-[10px] text-[#706B62]">Nora Delvaux</p>
                </div>
                <div className="p-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-[#7C3AED] font-semibold">4 · MAIRE</span>
                    <span className="text-[10px] text-[#706B62] font-mono">48h</span>
                  </div>
                  <p className="text-xs font-medium text-[#171614]">Signature</p>
                  <p className="text-[10px] text-[#706B62]">Camille Rivel</p>
                </div>
              </div>
            </div>

            {/* Feuille de lecture en Source Serif 4 */}
            <div className="p-5 rounded-[2px] border border-[#DDD7CB] bg-[#FFFFFF] font-serif text-[#171614] space-y-3">
              <div className="text-center border-b border-[#DDD7CB] pb-2 font-sans">
                <p className="text-[10px] font-mono uppercase tracking-widest text-[#706B62]">RÉPUBLIQUE FRANÇAISE</p>
                <p className="text-xs font-semibold text-[#171614] mt-0.5">VILLE DE KERAVEL-SUR-RIVE</p>
                <p className="text-[10px] text-[#706B62] font-mono mt-0.5">Direction Générale des Services</p>
              </div>

              <div className="text-[13px] leading-relaxed whitespace-pre-wrap font-serif text-[#171614] max-w-[65ch] mx-auto py-2">
                {renderedActeText}
              </div>

              <div className="pt-3 border-t border-[#DDD7CB] text-right text-xs font-sans text-[#706B62] space-y-0.5">
                <p className="font-medium text-[#171614]">Le Maire de Keravel-sur-Rive, Camille Rivel</p>
                <p className="text-[10px] text-[#706B62] italic">Exemple de recette</p>
              </div>
            </div>

          </div>
        )}

        {/* Footer avec 1 seul bouton primaire */}
        <div className="px-5 py-3 bg-[#FCFBF8] border-t border-[#DDD7CB] flex items-center justify-between shrink-0">
          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium text-[#4D4942] hover:text-[#171614] px-3 py-1.5 rounded-[2px] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px] flex items-center gap-1.5 cursor-pointer"
              >
                <span>Aperçu de l'acte →</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="text-xs font-medium text-[#4D4942] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] px-3 py-1.5 rounded-[2px] transition-colors cursor-pointer"
              >
                ← Modifier les paramètres
              </Button>
              <Button
                type="button"
                onClick={handleSubmit}
                className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px] flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Créer l’exemple temporaire</span>
              </Button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
