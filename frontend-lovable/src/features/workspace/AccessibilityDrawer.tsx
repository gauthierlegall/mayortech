import React, { useEffect, useState } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

export interface AccessibilityPreferences {
  scale: 'normal' | 'large' | 'xlarge';
  highContrast: boolean;
  wideSpacing: boolean;
  underlineLinks: boolean;
  reducedMotion: boolean;
}

const STORAGE_KEY = 'mandat_a11y_prefs';

const DEFAULT_PREFS: AccessibilityPreferences = {
  scale: 'normal',
  highContrast: false,
  wideSpacing: false,
  underlineLinks: false,
  reducedMotion: false,
};

function readPrefs(): AccessibilityPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      scale: parsed.scale === 'large' || parsed.scale === 'xlarge' ? parsed.scale : 'normal',
      highContrast: Boolean(parsed.highContrast),
      wideSpacing: Boolean(parsed.wideSpacing),
      underlineLinks: Boolean(parsed.underlineLinks),
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function applyAccessibilityPreferences(prefs: AccessibilityPreferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.a11yScale = prefs.scale;
  root.dataset.a11yContrast = prefs.highContrast ? 'high' : 'standard';
  root.dataset.a11ySpacing = prefs.wideSpacing ? 'wide' : 'normal';
  root.dataset.a11yUnderline = prefs.underlineLinks ? 'on' : 'off';
  root.dataset.a11yMotion = prefs.reducedMotion ? 'reduced' : 'normal';
  // Preserve original Mandat light palette even if older localStorage data had dark mode enabled.
  root.classList.remove('dark');
  delete root.dataset.a11yTheme;
}

export function initAccessibilityPreferences() {
  applyAccessibilityPreferences(readPrefs());
}

export function AccessibilityDrawer() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(() => readPrefs());

  useEffect(() => {
    applyAccessibilityPreferences(prefs);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [prefs]);

  const resetPrefs = () => setPrefs(DEFAULT_PREFS);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Réglages d’accessibilité RGAA"
        title="Accessibilité & Confort visuel"
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FCFBF8] hover:bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] text-xs text-[#4D4942] transition-colors cursor-pointer"
      >
        <Eye size={14} className="text-[#4D4942] shrink-0" aria-hidden="true" />
        <span>Accessibilité RGAA</span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] overflow-y-auto"
        >
          <SheetHeader className="pb-4 border-b border-[#DDD7CB] text-left">
            <SheetTitle className="font-serif text-lg text-[#171614] font-medium">
              Accessibilité & Confort visuel
            </SheetTitle>
            <SheetDescription className="text-xs text-[#4D4942]">
              Ces réglages adaptent l’affichage sur cet appareil selon le référentiel RGAA et sont mémorisés localement.
            </SheetDescription>
          </SheetHeader>

          <div className="py-5 space-y-6 text-xs">
            {/* Taille du texte */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                1. Taille du texte
              </h3>
              <div role="radiogroup" aria-label="Taille du texte" className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'normal', label: 'A', desc: 'Normale' },
                    { id: 'large', label: 'A+', desc: 'Grande' },
                    { id: 'xlarge', label: 'A++', desc: 'Très grande' },
                  ] as const
                ).map((item) => {
                  const selected = prefs.scale === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPrefs((prev) => ({ ...prev, scale: item.id }))}
                      className={`p-2.5 rounded-[4px] border text-center cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#171614] text-[#FCFBF8] border-[#171614] font-semibold'
                          : 'bg-[#FFFFFF] text-[#171614] border-[#DDD7CB] hover:bg-[#ECE7DC]'
                      }`}
                    >
                      <span className="block text-sm font-bold">{item.label}</span>
                      <span className="block text-[10px] opacity-85 mt-0.5">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Lecture & Mouvements */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#706B62]">
                2. Lecture & Repères visuels
              </h3>
              <div className="divide-y divide-[#DDD7CB] border border-[#DDD7CB] rounded-[4px] bg-[#FFFFFF]">
                {(
                  [
                    {
                      key: 'highContrast',
                      label: 'Contraste élevé',
                      hint: 'Texte noir renforcé et bordures nettes pour une lisibilité maximale.',
                    },
                    {
                      key: 'wideSpacing',
                      label: 'Texte plus espacé',
                      hint: 'Augmente l’interlignage et l’espacement des caractères.',
                    },
                    {
                      key: 'underlineLinks',
                      label: 'Souligner tous les liens',
                      hint: 'Rend chaque lien repérable indépendamment de la couleur.',
                    },
                    {
                      key: 'reducedMotion',
                      label: 'Réduire les animations',
                      hint: 'Supprime les transitions et déplacements automatiques.',
                    },
                  ] as const
                ).map((opt) => {
                  const checked = prefs[opt.key];
                  return (
                    <div key={opt.key} className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="text-xs font-semibold text-[#171614] block">
                          {opt.label}
                        </strong>
                        <span className="text-[11px] text-[#706B62] block leading-snug mt-0.5">
                          {opt.hint}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        aria-label={opt.label}
                        onClick={() => setPrefs((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))}
                        className={`w-11 h-6 rounded-full border transition-colors shrink-0 p-0.5 cursor-pointer flex items-center ${
                          checked
                            ? 'bg-[#171614] border-[#171614] justify-end'
                            : 'bg-[#ECE7DC] border-[#BFB7A8] justify-start'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full bg-[#FFFFFF] shadow-xs" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="pt-3 border-t border-[#DDD7CB] flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" onClick={resetPrefs} className="text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC]">
                <RotateCcw size={13} className="mr-1.5" aria-hidden="true" />
                Réinitialiser
              </Button>
              <Button type="button" size="sm" onClick={() => setOpen(false)} className="text-xs bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8]">
                Fermer
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
