import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  FileText,
  CheckCircle2,
  ArrowRight,
  CornerDownLeft,
  X,
  ShieldCheck,
  Calendar,
  User,
  HardHat,
  Plus,
  SlidersHorizontal,
  Layers,
  Zap,
  Building2,
  Stamp,
  UserCheck
} from 'lucide-react';
import { useOrganizationModules } from './organization-modules-context';
import {useWorkspace} from './context';
import {usesMunicipalExamples} from './workspace-presentation.mjs';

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
  const {state,session}=useWorkspace();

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
      {id:'actions',category:'actions',title:'Voir les actions',subtitle:'Suivre les tâches et leur échéance',icon:<CheckCircle2 size={16}/>,action:navigate('/actions')},
      {id:'planning',category:'actions',title:'Ouvrir le planning',subtitle:'Échéances et périodes des dossiers autorisés',icon:<Calendar size={16}/>,action:navigate('/planning')},
    ];
    if(hasModule('travaux_terrain'))items.push({id:'terrain',category:'actions',title:'Ouvrir le suivi terrain',subtitle:'Constats, réserves et interventions',icon:<HardHat size={16}/>,action:navigate('/terrain')});
    if(usesMunicipalExamples(session))items.push({id:'circuits',category:'actions',title:'Consulter les exemples de circuits',subtitle:'Exemples fictifs en consultation',icon:<ShieldCheck size={16}/>,action:navigate('/workflows')});
    for(const project of state.projects)items.push({
      id:'dossier-'+project.id,
      category:'dossiers',
      title:project.title,
      subtitle:[project.ref,project.status].filter(Boolean).join(' · '),
      icon:<FileText size={16}/>,
      action:navigate('/chantiers/'+encodeURIComponent(project.id)),
    });
    return items;
  }, [hasModule,onClose,session,state.projects]);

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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-[#171614]/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] overflow-hidden flex flex-col max-h-[80vh] animate-in zoom-in-95 duration-150 text-[#171614]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#DDD7CB] bg-[#FCFBF8]">
          <Search className="w-4 h-4 text-[#706B62] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Rechercher un dossier, un arrêté, un agent ou une action..."
            className="flex-1 text-xs text-[#171614] placeholder:text-[#706B62] focus:outline-none bg-transparent"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 text-[#706B62] hover:text-[#171614] rounded-[2px]"
              title="Effacer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#706B62] bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px]">
            Échap
          </kbd>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-3 text-xs bg-[#F4F1EA]">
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
                        <div
                          key={item.id}
                          onClick={() => item.action()}
                          onMouseEnter={() => setSelectedIndex(itemGlobalIndex)}
                          className={`flex items-center justify-between px-3 py-2 rounded-[2px] cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#ECE7DC] text-[#171614]'
                              : 'text-[#4D4942] hover:bg-[#FFFFFF]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className={`w-6 h-6 rounded-[2px] flex items-center justify-center shrink-0 border ${
                                isSelected ? 'bg-[#FFFFFF] border-[#DDD7CB] text-[#16379E]' : 'bg-[#FCFBF8] border-[#DDD7CB] text-[#706B62]'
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
                                    : 'bg-[#FCFBF8] text-[#16379E] border-[#DDD7CB]'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="w-3.5 h-3.5 text-[#16379E] shrink-0" />
                            )}
                          </div>
                        </div>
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
      </div>
    </div>
  );
}
