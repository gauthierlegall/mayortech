import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  FileText,
  CheckCircle2,
  CornerDownLeft,
  X,
  ShieldCheck,
  Calendar,
  HardHat,
  Sun,
  Settings,
  Network,
  MessageSquare,
  ClipboardCheck,
  Coins,
  GitBranch,
  Landmark,
  Mail,
  Play,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { openAssistant } from './assistant-events';
import { useOrganizationModules } from './organization-modules-context';
import {useWorkspace} from './context';
import {usesMunicipalExamples} from './workspace-presentation.mjs';
import {useValidationDossiers} from '../workflow/validation/validationStore';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  category: 'actions' | 'dossiers' | 'annuaire';
  title: string;
  subtitle: string;
  badge?: string;
  badgeColor?: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple';
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPaletteModal({
  isOpen,
  onClose,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const { hasModule } = useOrganizationModules();
  const {state,session,bootstrap}=useWorkspace();
  const {dossiers:validationDossiers}=useValidationDossiers();

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Global keydown for palette
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Trigger open via custom event
          window.dispatchEvent(new CustomEvent('mayortech:open-palette'));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const navigate=(path:string)=>()=>{onClose();window.location.hash=path;};
    const items:PaletteItem[]=[
      {id:'accueil',category:'actions',title:'Accueil',subtitle:'Tableau de bord et échéances prioritaires',icon:<Sun size={16}/>,action:navigate('/')},
      {id:'actions',category:'actions',title:'Voir les actions',subtitle:'Suivre les tâches et leur échéance',icon:<CheckCircle2 size={16}/>,action:navigate('/actions')},
      {id:'review',category:'actions',title:'À vérifier',subtitle:'Propositions extraites en attente de décision',icon:<ClipboardCheck size={16}/>,action:navigate('/review')},
      {id:'agenda',category:'actions',title:'Agenda',subtitle:'Rendez-vous et séances programmées',icon:<Calendar size={16}/>,action:navigate('/agenda')},
      {id:'planning',category:'actions',title:'Ouvrir le planning',subtitle:'Échéances et périodes des dossiers autorisés',icon:<Calendar size={16}/>,action:navigate('/planning')},
      {id:'messagerie',category:'actions',title:'Messagerie & Brouillons',subtitle:'Courriels entrants, contexte dossiers et brouillons Outlook',icon:<Mail size={16}/>,action:navigate('/messagerie')},
      {id:'registre',category:'actions',title:'Registre public des actes',subtitle:'Actes publiés & exécutoires (ordonnance 2021-1310)',icon:<ScrollText size={16}/>,action:navigate('/registre-public')},
      {id:'parametres',category:'actions',title:'Paramètres',subtitle:'Apparence, membres, modules et journaux',icon:<Settings size={16}/>,action:navigate('/parametres')},
    ];
    if(hasModule('conseil_seances')){
      items.push(
        {id:'seances',category:'actions',title:'Conseil municipal & Quorum',subtitle:'Ordre du jour, scrutins et procès-verbal L. 2121-15',icon:<Landmark size={16}/>,action:navigate('/seances')},
        {id:'seances-delais',category:'actions',title:'Calculateur délais CGCT',subtitle:'Jours francs (L. 2121-11 / L. 2121-12) et convocation type',icon:<Landmark size={16}/>,action:navigate('/seances?tab=delais')},
      );
    }
    if(hasModule('travaux_terrain'))items.push({id:'terrain',category:'actions',title:'Ouvrir le suivi terrain',subtitle:'Constats, réserves et interventions',icon:<HardHat size={16}/>,action:navigate('/terrain')});
    if(session?.public_demo===true||bootstrap?.access?.published_organigramme===true)items.push({id:'organigramme',category:'actions',title:'Organigramme',subtitle:'Services et rattachements publiés de la collectivité',icon:<Network size={16}/>,action:navigate('/organigramme')});
    if(hasModule('ai_assistant')){
      items.push(
        {id:'atelier-ia',category:'actions',title:'Atelier IA & Juridique',subtitle:'8 experts métier, corpus CGCT et export de projets d’actes',icon:<Sparkles size={16}/>,action:navigate('/assistant')},
        {id:'radar-subventions',category:'actions',title:'Radar Subventions (6 guichets)',subtitle:'DETR, DSIL, Fonds Vert, Territoires d’IA, FEDER, Aménités',icon:<Coins size={16}/>,action:navigate('/assistant?tab=subventions')},
        {id:'ia-delib',category:'actions',title:'Expert IA : Rédiger une délibération',subtitle:'Visas, considérants, dispositif et contrôle M57',icon:<Sparkles size={16}/>,action:navigate('/assistant?expert=deliberation')},
        {id:'ia-juridique',category:'actions',title:'Expert IA : Contrôle légalité CGCT',subtitle:'Vérification délais de convocation et note de synthèse',icon:<Sparkles size={16}/>,action:navigate('/assistant?expert=juridique')},
        {id:'ia-pv',category:'actions',title:'Expert IA : Brouillon PV L.2121-15',subtitle:'Procès-verbal et fiches-décisions de séance',icon:<Sparkles size={16}/>,action:navigate('/assistant?expert=pv')},
        {id:'ia-rgpd',category:'actions',title:'Expert IA : Anonymisation RGPD',subtitle:'Masquage des données personnelles avant publication',icon:<Sparkles size={16}/>,action:navigate('/assistant?expert=anonymisation')},
        {id:'assistant',category:'actions',title:'Ouvrir l’assistant flottant',subtitle:'Poser une question sur vos dossiers',icon:<MessageSquare size={16}/>,action:()=>{onClose();openAssistant();}},
      );
    }
    if(usesMunicipalExamples(session)){
      items.push(
        {id:'circuits',category:'actions',title:'Circuits à valider',subtitle:'Lecteur d’actes, comparatif et visas municipaux',icon:<ShieldCheck size={16}/>,action:navigate('/workflows')},
        {id:'parapheur',category:'actions',title:'Mode Parapheur en rafale',subtitle:'Viser ou renvoyer les dossiers en attente',badge:'Rafale',icon:<Play size={16}/>,action:navigate('/workflows?parapheur=1')},
        {id:'workflows-suivi',category:'actions',title:'Suivi BPMN & Simulation',subtitle:'Jalonnement des étapes, SLA et simulation',icon:<GitBranch size={16}/>,action:navigate('/workflows/suivi')},
        {id:'concepteur',category:'actions',title:'Concepteur de circuits',subtitle:'Modèles Liste/Graphe et export BPMN JSON',icon:<GitBranch size={16}/>,action:navigate('/concepteur')},
      );
      for(const dossier of validationDossiers){
        items.push({
          id:'workflow-'+dossier.id,
          category:'dossiers',
          title:`${dossier.id} · ${dossier.title || dossier.circuitLabel}`,
          subtitle:[dossier.applicant,dossier.circuitLabel].filter(Boolean).join(' · '),
          badge:dossier.status==='signed'?'Visé':dossier.status==='rejected'?'Refusé':dossier.slaDeadline?.split(' ')[0],
          badgeColor:dossier.status==='signed'?'emerald':dossier.status==='rejected'?'rose':'amber',
          icon:<ShieldCheck size={16}/>,
          action:navigate('/workflows?dossier='+encodeURIComponent(dossier.id)),
        });
      }
    }
    for(const project of state.projects)items.push({
      id:'dossier-'+project.id,
      category:'dossiers',
      title:project.title,
      subtitle:[project.ref,project.status].filter(Boolean).join(' · '),
      icon:<FileText size={16}/>,
      action:navigate('/chantiers/'+encodeURIComponent(project.id)),
    });
    return items;
  }, [bootstrap?.access?.published_organigramme,hasModule,onClose,session,state.projects,validationDossiers]);

  // Filtered items
  const filteredItems = useMemo(() => {
    if (!query.trim()) return allItems;
    const q = query.toLowerCase().trim();
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.badge && item.badge.toLowerCase().includes(q))
    );
  }, [allItems, query]);

  // Clamp selection
  useEffect(() => {
    if (selectedIndex >= filteredItems.length) {
      setSelectedIndex(Math.max(0, filteredItems.length - 1));
    }
  }, [filteredItems, selectedIndex]);

  // Key navigation
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = filteredItems[selectedIndex];
      if (current) {
        current.action();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        style={{ maxHeight: 'min(74vh, 640px)' }}
        className="max-w-2xl p-0 gap-0 bg-[#FCFBF8] border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] overflow-hidden flex flex-col max-h-[min(74vh,640px)] text-[#171614] font-sans"
      >
        <DialogTitle className="sr-only">Recherche rapide</DialogTitle>
        <DialogDescription className="sr-only">Rechercher une rubrique, une action ou un dossier municipal</DialogDescription>
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 pr-12 border-b border-[#DDD7CB] focus-within:border-b-[#171614] bg-[#FCFBF8]">
          <Search className="w-4 h-4 text-[#706B62] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Rechercher un dossier, un arrêté, un agent ou une action"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Rechercher un dossier, un arrêté, un agent ou une action..."
            style={{ outline: 'none', boxShadow: 'none' }}
            className="flex-1 text-xs text-[#171614] placeholder:text-[#706B62] border-0 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 bg-transparent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 text-[#706B62] hover:text-[#171614] rounded-[2px]"
              aria-label="Effacer la recherche"
              title="Effacer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Results List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3 text-xs bg-[#F4F1EA]">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-[#706B62] space-y-1">
              <p className="font-medium text-[#171614]">Aucun résultat trouvé pour « {query} »</p>
              <p className="text-xs text-[#706B62]">Essayez une référence (ex: PC-2026), un nom ou une rue.</p>
            </div>
          ) : (
            <>
              {/* Group by category */}
              {(['actions', 'dossiers', 'annuaire'] as const).map((cat) => {
                const groupItems = filteredItems.filter((item) => item.category === cat);
                if (groupItems.length === 0) return null;

                const catLabels = {
                  actions: 'Actions rapides',
                  dossiers: 'Dossiers & Actes en cours',
                  annuaire: 'Annuaire & Chantiers municipaux',
                };

                return (
                  <div key={cat} className="space-y-1">
                    <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                      {catLabels[cat]}
                    </div>
                    {groupItems.map((item) => {
                      const itemGlobalIndex = filteredItems.indexOf(item);
                      const isSelected = itemGlobalIndex === selectedIndex;

                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => item.action()}
                          onMouseEnter={() => setSelectedIndex(itemGlobalIndex)}
                          className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-[2px] cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#ECE7DC] text-[#171614]'
                              : 'text-[#4D4942] hover:bg-[#FFFFFF]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className={`w-6 h-6 rounded-[2px] flex items-center justify-center shrink-0 border ${
                                isSelected ? 'bg-[#FFFFFF] border-[#DDD7CB] text-[#171614]' : 'bg-[#FCFBF8] border-[#DDD7CB] text-[#706B62]'
                              }`}
                            >
                              {item.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-xs text-[#171614] truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-[#706B62] truncate">
                                {item.subtitle}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-3">
                            {item.badge && (
                              <span
                                className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-[2px] border ${
                                  item.badgeColor === 'rose'
                                    ? 'bg-[#FCFBF8] text-[#A62A22] border-[#DDD7CB]'
                                    : item.badgeColor === 'emerald'
                                    ? 'bg-[#FCFBF8] text-[#1E5A3B] border-[#DDD7CB]'
                                    : item.badgeColor === 'amber'
                                    ? 'bg-[#FCFBF8] text-[#945A14] border-[#DDD7CB]'
                                    : 'bg-[#FCFBF8] text-[#171614] border-[#DDD7CB]'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="w-3.5 h-3.5 text-[#171614] shrink-0" aria-hidden="true" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 bg-[#FCFBF8] border-t border-[#DDD7CB] flex items-center justify-between text-[11px] text-[#706B62]">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] font-mono text-[10px] text-[#171614]">↑</kbd>
              <kbd className="px-1.5 py-0.5 bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] font-mono text-[10px] text-[#171614]">↓</kbd>
              <span>Naviguer</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] font-mono text-[10px] text-[#171614]">Entrée</kbd>
              <span>Ouvrir</span>
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
