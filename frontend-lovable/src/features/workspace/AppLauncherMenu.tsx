import React, { useEffect, useId, useRef, useState } from 'react';
import {
  CalendarDays,
  ChartNoAxesGantt,
  CheckCircle2,
  Coins,
  FileText,
  GitBranch,
  HardHat,
  Landmark,
  LayoutGrid,
  Mail,
  MapPin,
  Network,
  Play,
  ScrollText,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useOrganizationModules } from './organization-modules-context';

interface LauncherTile {
  label: string;
  sublabel: string;
  href: string;
  moduleKey?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

interface LauncherGroup {
  title: string;
  items: LauncherTile[];
}

const LAUNCHER_GROUPS: LauncherGroup[] = [
  {
    title: 'Pilotage & Exécutif',
    items: [
      { label: 'Cockpit Accueil', sublabel: 'KPI & priorités', href: '#/', icon: Sun },
      { label: 'Circuits à valider', sublabel: 'Actes & visas', href: '#/workflows', moduleKey: 'core_workflows', icon: CheckCircle2 },
      { label: 'Mode Parapheur', sublabel: 'Traitement rafale', href: '#/workflows?parapheur=1', moduleKey: 'core_workflows', icon: Play },
      { label: 'Suivi BPMN', sublabel: 'Simulation & délais', href: '#/workflows/suivi', moduleKey: 'core_workflows', icon: GitBranch },
      { label: 'Concepteur', sublabel: 'Modèles de circuits', href: '#/concepteur', moduleKey: 'core_workflows', icon: GitBranch },
      { label: 'Conseil municipal', sublabel: 'Quorum, délais & PV', href: '#/seances', moduleKey: 'conseil_seances', icon: Landmark },
    ],
  },
  {
    title: 'Copilote IA & Données',
    items: [
      { label: 'Atelier IA & Actes', sublabel: 'Rédaction & CGCT', href: '#/assistant', moduleKey: 'ai_assistant', icon: Sparkles },
      { label: 'Radar Subventions', sublabel: 'DETR, DSIL, IA 50%', href: '#/assistant?tab=subventions', moduleKey: 'ai_assistant', icon: Coins },
    ],
  },
  {
    title: 'Territoire & Gouvernance',
    items: [
      { label: 'Dossiers & Pôles', sublabel: 'M57, ADS, CCAS, Culture', href: '#/dossiers', icon: FileText },
      { label: 'Messagerie & Brouillons', sublabel: 'Courriels & réponses IA', href: '#/messagerie', moduleKey: 'messagerie_eml', icon: Mail },
      { label: 'Registre public', sublabel: 'Actes publiés & exécutoires', href: '#/registre-public', icon: ScrollText },
      { label: 'Planning Gantt', sublabel: 'Jalons chantiers', href: '#/planning?view=gantt', moduleKey: 'travaux_terrain', icon: ChartNoAxesGantt },
      { label: 'Suivi terrain', sublabel: 'Remontées CTM', href: '#/terrain', moduleKey: 'travaux_terrain', icon: MapPin },
      { label: 'Agenda municipal', sublabel: 'Visites & instances', href: '#/agenda', icon: CalendarDays },
      { label: 'Organigramme', sublabel: 'Élus & délégations', href: '#/organigramme', moduleKey: 'core_directory', icon: Network },
      { label: 'Paramètres', sublabel: 'Modules & accès', href: '#/parametres', icon: Settings },
    ],
  },
];

export function AppLauncherMenu() {
  const { hasModule } = useOrganizationModules();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Ouvrir le lanceur des services municipaux"
        title="Lanceur des services municipaux (Gaufrier)"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[2px] text-xs transition-colors cursor-pointer ${
          open
            ? 'bg-[#ECE7DC] border-[#171614] text-[#171614]'
            : 'bg-[#FCFBF8] hover:bg-[#ECE7DC] border-[#DDD7CB] text-[#4D4942]'
        }`}
      >
        <LayoutGrid size={14} className="shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">Applications</span>
      </button>

      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Catalogue des services Mandat IA"
          style={{
            backgroundColor: '#FCFBF8',
            color: '#171614',
          }}
          className="fixed sm:absolute right-3 sm:right-0 top-[54px] sm:top-full sm:mt-2 z-[70] w-[min(94vw,430px)] max-h-[80vh] overflow-y-auto rounded-[6px] border border-[#DDD7CB] p-3.5 shadow-[0_16px_40px_rgba(23,22,20,0.14)] space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#DDD7CB] pb-2">
            <div>
              <strong className="text-xs font-semibold text-[#171614] block">
                Suite municipale intégrée
              </strong>
              <span className="text-[11px] text-[#706B62]">
                Accès direct aux pôles et briques activés
              </span>
            </div>
            <HardHat size={15} className="text-[#4D4942] shrink-0" aria-hidden="true" />
          </div>

          {LAUNCHER_GROUPS.map((group) => (
            <section key={group.title} className="space-y-1.5">
              <h3 className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                {group.title}
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const enabled = item.moduleKey ? hasModule(item.moduleKey) : true;
                  return (
                    <a
                      key={item.href + item.label}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-start gap-2 p-2 rounded-[4px] border transition-colors ${
                        enabled
                          ? 'bg-[#FFFFFF] border-[#DDD7CB] hover:border-[#BFB7A8] hover:bg-[#F4F1EA] text-[#171614]'
                          : 'bg-[#F4F1EA] border-[#DDD7CB]/60 text-[#706B62] opacity-75'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-[3px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#171614] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon size={13} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold leading-tight truncate">
                            {item.label}
                          </span>
                          {item.moduleKey && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                enabled ? 'bg-[#1E5A3B]' : 'bg-[#9E9689]'
                              }`}
                              title={enabled ? 'Module actif' : 'Module désactivé'}
                            />
                          )}
                        </span>
                        <span className="block text-[10px] text-[#706B62] truncate mt-0.5">
                          {enabled ? item.sublabel : 'Module désactivé'}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
