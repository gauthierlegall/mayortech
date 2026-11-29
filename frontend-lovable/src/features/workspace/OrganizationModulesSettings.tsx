import React from 'react';
import {
  Sparkle,
  Lock,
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
  Users,
  GitBranch,
  FileCheck2,
  Layers,
  Info,
  CheckCircle2
} from 'lucide-react';
import { useOrganizationModules } from './organization-modules-context';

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

export function OrganizationModulesSettings() {
  const { catalog, presets, modules, hasModule, toggleModule, applyPreset } = useOrganizationModules();

  const activePresetId = React.useMemo(() => {
    const sorted = [...modules].sort();
    for (const [id, pr] of Object.entries(presets)) {
      const sortedPr = [...pr.modules].sort();
      if (sorted.length === sortedPr.length && sorted.every((k, i) => k === sortedPr[i])) {
        return id;
      }
    }
    return '';
  }, [modules, presets]);

  return (
    <div className="space-y-6 text-slate-800">
      <div className="flex items-center justify-between pb-3 border-b border-stone-200">
        <div>
          <h2 className="font-serif text-base font-normal text-[#171614]">Périmètre des modules activés</h2>
          <p className="text-xs text-[#706B62] mt-0.5">Activation ou masquage à chaud sans rupture d'archivage.</p>
        </div>
        <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-[2px] bg-[#ECE7DC] text-[#4D4942] border border-[#DDD7CB]">
          {modules.length} modules actifs
        </span>
      </div>

      {/* Table sobre des modules */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#171614]">
            <thead className="bg-[#FAF8F5] border-b border-[#DDD7CB] text-[11px] font-mono text-[#706B62] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Périmètre</th>
                <th className="py-3 px-4">État</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {catalog.map((mod) => {
                const isSocle = mod.category === 'socle';
                const isChecked = hasModule(mod.key);
                const Icon = ICON_MAP[mod.icon] || Layers;
                return (
                  <tr key={mod.key} className="hover:bg-stone-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-md bg-stone-100 text-[#171614] flex items-center justify-center shrink-0 border border-stone-200">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="font-semibold text-stone-900">{mod.name}</p>
                          <p className="text-[11px] text-stone-500 leading-snug">{mod.description}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-stone-500 whitespace-nowrap">
                      {isSocle ? (
                        <span className="font-mono text-[10px] bg-stone-100 px-2 py-0.5 rounded border border-stone-200 text-stone-700">Socle régalien</span>
                      ) : (
                        <span className="font-mono text-[10px] text-stone-600">{mod.circuits?.join(', ') || 'Option'}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isSocle ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-stone-700 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#171614]" />
                          Inclus (socle)
                        </span>
                      ) : isChecked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-stone-700 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          Actif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-stone-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-300" />
                          Inactif
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isSocle ? (
                        <span className="text-[11px] text-stone-400 font-medium">Obligatoire</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleModule(mod.key)}
                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer border ${
                            isChecked
                              ? 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                              : 'bg-[#171614] border-[#102A4C] text-white hover:bg-[#193D6B]'
                          }`}
                        >
                          {isChecked ? 'Désactiver' : 'Activer'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
