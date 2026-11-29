import React, { useState } from 'react';
import {
  X,
  Building2,
  Users,
  GitBranch,
  FileCheck2,
  Building,
  Anchor,
  HardHat,
  GraduationCap,
  Coins,
  Landmark,
  Mail,
  
  Send,
  ShieldCheck,
  Smartphone,
  Lock,
  Check,
  ChevronRight,
  ChevronLeft,
  UploadCloud,
  FileSpreadsheet,
  Link2,
  Sparkle,
  Layers,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOrganizationModules, ModuleItem } from './organization-modules-context';

const ICON_MAP: Record<string, React.ElementType> = {
  Users,
  GitBranch,
  FileCheck2,
  Building,
  Anchor,
  HardHat,
  GraduationCap,
  Coins,
  Landmark,
  Mail,
  
  Send,
  ShieldCheck,
  Smartphone,
};

interface OrganizationCreationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function OrganizationCreationWizardModal({ isOpen, onClose }: OrganizationCreationWizardModalProps) {
  const { catalog, presets, createOrganization } = useOrganizationModules();

  const [step, setStep] = useState<1 | 2 | 3>(2); // Start at Step 2 or allow 1->2->3 navigation
  const [name, setName] = useState('');
  const [inseeCode, setInseeCode] = useState('');
  const [stratum, setStratum] = useState('3500-15000');
  const [emailDomain, setEmailDomain] = useState('');
  
  // Selected modules set
  const [selectedModules, setSelectedModules] = useState<string[]>(() =>
    catalog.map((m) => m.key)
  );
  const [activePreset, setActivePreset] = useState<string>('commune_littorale');

  // Dynamic matching preset
  const currentActivePreset = React.useMemo(() => {
    const sorted = [...selectedModules].sort();
    for (const [id, pr] of Object.entries(presets)) {
      const sortedPr = [...pr.modules].sort();
      if (sorted.length === sortedPr.length && sorted.every((k, i) => k === sortedPr[i])) {
        return id;
      }
    }
    return activePreset;
  }, [selectedModules, presets, activePreset]);

  // Step 3 fields
  const [mayorName, setMayorName] = useState('');
  const [dgsName, setDgsName] = useState('');
  const [enrollmentMode, setEnrollmentMode] = useState<'invite_links' | 'import_file'>('invite_links');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleToggleModule = (key: string) => {
    const item = catalog.find((m) => m.key === key);
    if (item?.locked) return;

    setActivePreset(''); // Unset preset when customized
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleApplyPreset = (presetId: string) => {
    const p = presets[presetId];
    if (!p) return;
    setActivePreset(presetId);
    setSelectedModules(p.modules);
  };

  // Circuit templates count calculation
  const readyCircuitsCount = selectedModules.reduce((acc, k) => {
    const item = catalog.find((m) => m.key === k);
    return acc + (item ? item.circuits.length : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createOrganization({
        name,
        insee_code: inseeCode,
        stratum,
        email_domain: emailDomain,
        enabled_modules: selectedModules,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="w-full max-w-4xl bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] flex flex-col max-h-[92vh] overflow-hidden font-sans text-[#171614]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] flex items-center justify-center text-[#16379E]">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-serif font-medium text-[#171614]">
                  Assistant d’Enrôlement & Déploiement Collectivité
                </h2>
                <span className="text-[10px] font-mono text-[#16379E] bg-[#FCFBF8] border border-[#DDD7CB] px-2 py-0.5 rounded-[2px]">
                  Mandat v3.0
                </span>
              </div>
              <p className="text-xs text-[#706B62]">
                Configuration sur-mesure du périmètre modulaire et amorçage souverain
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progression Bar */}
        <div className="grid grid-cols-3 border-b border-[#DDD7CB] bg-[#FCFBF8] text-xs font-medium shrink-0">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`py-2.5 px-4 flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              step === 1
                ? 'border-[#171614] text-[#171614] bg-[#ECE7DC]/40 font-semibold'
                : 'border-transparent text-[#706B62] hover:text-[#171614]'
            }`}
          >
            <span className={`w-5 h-5 rounded-[2px] text-[11px] font-mono flex items-center justify-center ${step === 1 ? 'bg-[#171614] text-[#FCFBF8]' : 'bg-[#ECE7DC] text-[#706B62]'}`}>
              1
            </span>
            <span>Identité Mairie</span>
          </button>

          <button
            type="button"
            onClick={() => setStep(2)}
            className={`py-2.5 px-4 flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              step === 2
                ? 'border-[#171614] text-[#171614] bg-[#ECE7DC]/40 font-semibold'
                : 'border-transparent text-[#706B62] hover:text-[#171614]'
            }`}
          >
            <span className={`w-5 h-5 rounded-[2px] text-[11px] font-mono flex items-center justify-center ${step === 2 ? 'bg-[#171614] text-[#FCFBF8]' : 'bg-[#ECE7DC] text-[#706B62]'}`}>
              2
            </span>
            <span>Modules & Périmètre</span>
          </button>

          <button
            type="button"
            onClick={() => setStep(3)}
            className={`py-2.5 px-4 flex items-center justify-center gap-2 border-b-2 transition-all cursor-pointer ${
              step === 3
                ? 'border-[#171614] text-[#171614] bg-[#ECE7DC]/40 font-semibold'
                : 'border-transparent text-[#706B62] hover:text-[#171614]'
            }`}
          >
            <span className={`w-5 h-5 rounded-[2px] text-[11px] font-mono flex items-center justify-center ${step === 3 ? 'bg-[#171614] text-[#FCFBF8]' : 'bg-[#ECE7DC] text-[#706B62]'}`}>
              3
            </span>
            <span>Têtes de pont & Équipes</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#F4F1EA]">
          {/* STEP 1: Identité */}
          {step === 1 && (
            <div className="space-y-5 max-w-2xl mx-auto py-2">
              <div className="space-y-1">
                <h3 className="text-sm font-serif font-medium text-[#171614]">1. Identité et Référencement de la Collectivité</h3>
                <p className="text-xs text-[#706B62]">
                  Renseignez les données officielles de la commune pour le scellement et les arrêtés municipaux.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="sm:col-span-2 space-y-1">
                  <label className="font-mono text-[11px] uppercase text-[#706B62]">Nom officiel de la Mairie / Collectivité *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-[#171614] focus:outline-none focus:border-[#171614]"
                    placeholder="ex. Ville de Keravel-sur-Rive"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-[11px] uppercase text-[#706B62]">Code INSEE / Département *</label>
                  <input
                    type="text"
                    value={inseeCode}
                    onChange={(e) => setInseeCode(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-[#171614] focus:outline-none focus:border-[#171614] font-mono"
                    placeholder="Code à 5 caractères"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-mono text-[11px] uppercase text-[#706B62]">Domaine email professionnel autorisé</label>
                  <input
                    type="text"
                    value={emailDomain}
                    onChange={(e) => setEmailDomain(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-[#171614] focus:outline-none focus:border-[#171614] font-mono"
                    placeholder="ex. keravel-sur-rive.example.invalid"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="font-mono text-[11px] uppercase text-[#706B62]">Strate démographique</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'less-3500', label: '< 3 500 hab.', sub: 'Petite commune rurale' },
                      { id: '3500-15000', label: '3 500 – 15 000 hab.', sub: 'Ville moyenne (ex. Keravel-sur-Rive)' },
                      { id: 'more-15000', label: '> 15 000 hab.', sub: 'Agglomération & Métropole' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStratum(st.id)}
                        className={`p-3 rounded-[2px] border text-left transition-all cursor-pointer ${
                          stratum === st.id
                            ? 'bg-[#FFFFFF] border-[#171614] ring-1 ring-[#171614]'
                            : 'bg-[#FCFBF8] border-[#DDD7CB] hover:border-[#BFB7A8]'
                        }`}
                      >
                        <div className="font-semibold text-xs text-[#171614]">{st.label}</div>
                        <div className="text-[10px] text-[#706B62] mt-0.5">{st.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Bento Grid Modules Selection */}
          {step === 2 && (
            <div className="space-y-6">
              {/* Presets Bar */}
              <div className="p-3 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkle className="w-4 h-4 text-[#16379E]" />
                  <span className="text-xs font-mono uppercase tracking-wider text-[#706B62]">
                    Profils pré-configurés en 1 clic :
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                  {Object.values(presets).map((pr) => {
                    const isSelected = currentActivePreset === pr.id;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => handleApplyPreset(pr.id)}
                        className={`px-3 py-1.5 rounded-[2px] border text-xs transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#171614] text-[#FCFBF8] border-[#171614] font-medium'
                            : 'bg-[#FCFBF8] text-[#4D4942] border-[#DDD7CB] hover:bg-[#ECE7DC]'
                        }`}
                      >
                        {pr.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bento Grid: 3 Categories */}
              <div className="space-y-3.5">
                {/* 1. Socle Obligatoire */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                      1. Socle Régalien Obligatoire (Inclus d’office)
                    </span>
                    <span className="text-[10px] font-mono text-[#706B62] bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                      Verrouillé · 3 modules
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {catalog
                      .filter((m) => m.category === 'socle')
                      .map((mod) => {
                        const Icon = ICON_MAP[mod.icon] || Layers;
                        return (
                          <div
                            key={mod.key}
                            className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] p-2.5 space-y-1.5 relative"
                          >
                            <div className="flex items-start justify-between">
                              <div className="w-7 h-7 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] flex items-center justify-center text-[#16379E]">
                                <Icon className="w-3.5 h-3.5" />
                              </div>
                              <span className="inline-flex items-center gap-1 text-[9px] font-mono text-[#706B62] bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Inclus</span>
                              </span>
                            </div>
                            <div>
                              <h4 className="text-xs font-semibold text-[#171614]">{mod.name}</h4>
                              <p className="text-[10.5px] text-[#706B62] leading-snug mt-0.5">
                                {mod.description}
                              </p>
                            </div>
                            <div className="pt-0.5 flex items-center gap-1 flex-wrap">
                              {mod.circuits.map((c, i) => (
                                <span key={i} className="text-[9px] font-mono text-[#16379E] bg-[#FCFBF8] px-1.5 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                                  {c}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* 2. Modules Métiers */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                      2. Modules Métiers à la Carte
                    </span>
                    <span className="text-[10px] text-[#706B62]">
                      Cochez selon les compétences de votre collectivité
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {catalog
                      .filter((m) => m.category === 'metier')
                      .map((mod) => {
                        const isChecked = selectedModules.includes(mod.key);
                        const Icon = ICON_MAP[mod.icon] || Layers;
                        return (
                          <div
                            key={mod.key}
                            onClick={() => handleToggleModule(mod.key)}
                            className={`rounded-[2px] p-2.5 border transition-all cursor-pointer relative space-y-1.5 ${
                              isChecked
                                ? 'bg-[#FFFFFF] border-[#171614] ring-1 ring-[#171614]'
                                : 'bg-[#FCFBF8] border-[#DDD7CB] opacity-70 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className={`w-7 h-7 rounded-[2px] flex items-center justify-center border ${isChecked ? 'bg-[#ECE7DC] text-[#16379E] border-[#DDD7CB]' : 'bg-[#FCFBF8] text-[#706B62] border-[#DDD7CB]'}`}>
                                <Icon className="w-3.5 h-3.5" />
                              </div>

                              {/* Toggle switch */}
                              <div
                                className={`w-8 h-4 rounded-[2px] p-0.5 transition-colors duration-200 ease-in-out ${
                                  isChecked ? 'bg-[#171614]' : 'bg-[#DDD7CB]'
                                }`}
                              >
                                <div
                                  className={`w-3 h-3 rounded-[1px] bg-[#FCFBF8] transform transition-transform duration-200 ease-in-out ${
                                    isChecked ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </div>
                            </div>

                            <div>
                              <h4 className="text-xs font-semibold text-[#171614]">{mod.name}</h4>
                              <p className="text-[10.5px] text-[#706B62] leading-snug mt-0.5 line-clamp-2">
                                {mod.description}
                              </p>
                            </div>

                            <div className="pt-0.5 flex items-center gap-1 flex-wrap">
                              {mod.circuits.map((c, i) => (
                                <span key={i} className="text-[9px] font-mono text-[#706B62] bg-[#FCFBF8] px-1.5 py-0.5 rounded-[2px] border border-[#DDD7CB] truncate max-w-full">
                                  {c}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* 3. Options & Connecteurs */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                      3. Options & Connecteurs Souverains (Désactivables pour charte sobre / zéro IA)
                    </span>
                    <span className="text-[10px] text-[#706B62]">
                      Conforme ANSSI & DINUM
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                    {catalog
                      .filter((m) => m.category === 'options')
                      .map((mod) => {
                        const isChecked = selectedModules.includes(mod.key);
                        const Icon = ICON_MAP[mod.icon] || Layers;
                        return (
                          <div
                            key={mod.key}
                            onClick={() => handleToggleModule(mod.key)}
                            className={`rounded-[2px] p-2.5 border transition-all cursor-pointer relative space-y-1.5 ${
                              isChecked
                                ? 'bg-[#FFFFFF] border-[#171614] ring-1 ring-[#171614]'
                                : 'bg-[#FCFBF8] border-[#DDD7CB] opacity-60 hover:opacity-100'
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className={`w-6 h-6 rounded-[2px] flex items-center justify-center border ${isChecked ? 'bg-[#ECE7DC] text-[#16379E] border-[#DDD7CB]' : 'bg-[#FCFBF8] text-[#706B62] border-[#DDD7CB]'}`}>
                                <Icon className="w-3 h-3" />
                              </div>

                              <div
                                className={`w-7 h-3.5 rounded-[2px] p-0.5 transition-colors duration-200 ease-in-out ${
                                  isChecked ? 'bg-[#171614]' : 'bg-[#DDD7CB]'
                                }`}
                              >
                                <div
                                  className={`w-2.5 h-2.5 rounded-[1px] bg-[#FCFBF8] transform transition-transform duration-200 ease-in-out ${
                                    isChecked ? 'translate-x-3.5' : 'translate-x-0'
                                  }`}
                                />
                              </div>
                            </div>

                            <div>
                              <h4 className="text-[11px] font-semibold text-[#171614]">{mod.name}</h4>
                              <p className="text-[9.5px] text-[#706B62] leading-tight mt-0.5 line-clamp-2">
                                {mod.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Clear Scroll / Configuration Notice */}
                <div className="p-2 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-center text-[10.5px] text-[#706B62] flex items-center justify-center gap-1.5 font-medium">
                  <Sparkle className="w-3 h-3 text-[#16379E] shrink-0" />
                  <span>Tous les modules ci-dessus peuvent être réactivés ou désactivés à chaud dans Paramètres &gt; Modules & Périmètre.</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Têtes de pont & Enrôlement */}
          {step === 3 && (
            <div className="space-y-6 max-w-2xl mx-auto py-2">
              <div className="space-y-1">
                <h3 className="text-sm font-serif font-medium text-[#171614]">3. Têtes de Pont & Déploiement des Équipes</h3>
                <p className="text-xs text-[#706B62]">
                  Définissez les signataires régaliens et choisissez le mode d’intégration des agents municipaux.
                </p>
              </div>

              {/* Têtes de pont */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-[2px] bg-[#FFFFFF] border border-[#DDD7CB] space-y-3">
                  <div className="flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-[#171614]" />
                    <span className="font-semibold text-[#171614]">Maire / Exécutif Municipal</span>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-[#706B62]">Nom & Prénom</label>
                    <input
                      type="text"
                      value={mayorName}
                      onChange={(e) => setMayorName(e.target.value)}
                      className="w-full mt-1 px-3 py-1.5 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] text-xs text-[#171614] focus:outline-none focus:border-[#171614]"
                      placeholder="ex. Camille Rivel"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-[2px] bg-[#FFFFFF] border border-[#DDD7CB] space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#16379E]" />
                    <span className="font-semibold text-[#171614]">Direction Générale des Services (DGS)</span>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-[#706B62]">Nom & Prénom</label>
                    <input
                      type="text"
                      value={dgsName}
                      onChange={(e) => setDgsName(e.target.value)}
                      className="w-full mt-1 px-3 py-1.5 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] text-xs text-[#171614] focus:outline-none focus:border-[#171614]"
                      placeholder="ex. Laurence Bernard"
                    />
                  </div>
                </div>
              </div>

              {/* Mode d'enrôlement */}
              <div className="space-y-3">
                <label className="text-xs font-mono uppercase text-[#706B62]">Mode de déploiement des agents municipaux</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setEnrollmentMode('invite_links')}
                    className={`p-4 rounded-[2px] border text-left transition-all cursor-pointer ${
                      enrollmentMode === 'invite_links'
                        ? 'bg-[#FFFFFF] border-[#171614] ring-1 ring-[#171614]'
                        : 'bg-[#FCFBF8] border-[#DDD7CB]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[#16379E] font-medium mb-1">
                      <Link2 className="w-4 h-4" />
                      <span>Liens sécurisés par pôle (Recommandé)</span>
                    </div>
                    <p className="text-[11px] text-[#706B62]">
                      Génère des invitations `/join/poleToken` avec approbation directe dans l’onglet « À valider » des chefs de service.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEnrollmentMode('import_file')}
                    className={`p-4 rounded-[2px] border text-left transition-all cursor-pointer ${
                      enrollmentMode === 'import_file'
                        ? 'bg-[#FFFFFF] border-[#171614] ring-1 ring-[#171614]'
                        : 'bg-[#FCFBF8] border-[#DDD7CB]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[#1E5A3B] font-medium mb-1">
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Import Organigramme (CSV / PDF)</span>
                    </div>
                    <p className="text-[11px] text-[#706B62]">
                      Glisser-déposer de votre organigramme municipal existant pour constitution instantanée de l’arbre hiérarchique.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Sticky Footer */}
        <div className="px-6 py-3.5 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-between shrink-0 text-xs">
          {/* Dynamic Counter */}
          <div className="flex items-center gap-2 font-medium text-[#706B62]">
            <span className="w-2 h-2 rounded-[1px] bg-[#1E5A3B]" />
            <span>
              <strong className="text-[#171614]">{selectedModules.length}</strong> modules actifs
            </span>
            <span className="text-[#DDD7CB]">·</span>
            <span className="text-[#16379E] bg-[#FCFBF8] px-2 py-0.5 rounded-[2px] font-mono border border-[#DDD7CB]">
              {readyCircuitsCount} modèles de circuits prêts
            </span>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep((s) => (s - 1) as any)}
                className="text-xs flex items-center gap-1 border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#4D4942] rounded-[2px]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Précédent</span>
              </Button>
            )}

            {step < 3 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 flex items-center gap-1 rounded-[4px]"
              >
                <span>Continuer</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 flex items-center gap-1.5 rounded-[4px]"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{submitting ? 'Initialisation…' : 'Créer l’organisation & activer'}</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
