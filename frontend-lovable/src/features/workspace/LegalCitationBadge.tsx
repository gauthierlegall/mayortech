import React, { useEffect, useId, useRef, useState } from 'react';
import { BookOpenCheck, CheckCircle2, X } from 'lucide-react';
import type { LegalCitation } from './legalCitations';

interface LegalCitationBadgeProps {
  citation: LegalCitation;
  index?: number;
}

/**
 * Clickable dashed legal citation pill displaying the verified verbatim text
 * and in-force badge, keeping verification close to generated or reviewed acts.
 */
export function LegalCitationBadge({ citation, index }: LegalCitationBadgeProps) {
  const [open, setOpen] = useState(false);
  const [popoverLayout, setPopoverLayout] = useState<
    { mode: 'left' | 'right' } | { mode: 'fixed'; top: number }
  >({ mode: 'left' });
  const containerRef = useRef<HTMLSpanElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const updatePlacement = () => {
      const el = containerRef.current;
      if (!el || typeof window === 'undefined') return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popoverWidth = 320;
      const margin = 16;

      if (vw < 480) {
        setPopoverLayout({
          mode: 'fixed',
          top: Math.max(12, Math.min(rect.bottom + 6, vh - 250)),
        });
        return;
      }

      const fitsLeftAligned = rect.left + popoverWidth <= vw - margin;
      const fitsRightAligned = rect.right - popoverWidth >= margin;
      if (fitsLeftAligned) {
        setPopoverLayout({ mode: 'left' });
      } else if (fitsRightAligned) {
        setPopoverLayout({ mode: 'right' });
      } else {
        setPopoverLayout({
          mode: 'fixed',
          top: Math.max(12, Math.min(rect.bottom + 6, vh - 250)),
        });
      }
    };

    updatePlacement();

    const onDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePlacement);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePlacement);
    };
  }, [open]);

  const popoverPositionClass =
    popoverLayout.mode === 'fixed'
      ? 'fixed left-4 right-4 z-[80] w-auto'
      : popoverLayout.mode === 'right'
      ? 'absolute right-0 top-full mt-1.5 z-50 w-80 max-w-[calc(100vw-2rem)]'
      : 'absolute left-0 top-full mt-1.5 z-50 w-80 max-w-[calc(100vw-2rem)]';

  return (
    <span ref={containerRef} className="relative inline-block align-baseline">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border border-dashed border-[#BFB7A8] bg-[#F4F1EA] hover:bg-[#ECE7DC] text-[#171614] text-[11px] font-mono font-medium transition-colors cursor-pointer"
        title={`${citation.code} — ${citation.article} (${citation.status})`}
      >
        {typeof index === 'number' && <span className="font-bold">[{index}]</span>}
        <span>{citation.shortLabel}</span>
        <CheckCircle2 size={11} className="text-[#1E5A3B] shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="region"
          aria-label={`${citation.code} — ${citation.article}`}
          style={{
            backgroundColor: '#FCFBF8',
            color: '#171614',
            ...(popoverLayout.mode === 'fixed' ? { top: `${popoverLayout.top}px` } : {}),
          }}
          className={`${popoverPositionClass} rounded-[6px] border border-[#DDD7CB] p-3.5 shadow-[0_12px_32px_rgba(23,22,20,0.14)] text-left font-sans`}
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                {citation.code}
              </p>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <strong className="text-xs font-semibold text-[#171614]">
                  {citation.article}
                </strong>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#EEF5F1] text-[#1E5A3B] border border-[#1E5A3B]/25 text-[10px] font-semibold">
                  <CheckCircle2 size={10} aria-hidden="true" />
                  {citation.status}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer l’extrait juridique"
              className="p-1 rounded-[3px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] cursor-pointer"
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
          <blockquote className="text-xs text-[#171614] leading-relaxed bg-[#F4F1EA] border-l-2 border-[#171614] px-2.5 py-2 rounded-r-[3px] m-0">
            « {citation.excerpt} »
          </blockquote>
          <p className="mt-2 text-[11px] text-[#4D4942] flex items-center gap-1.5">
            <BookOpenCheck size={12} className="text-[#4D4942] shrink-0" aria-hidden="true" />
            <span>{citation.scopeNote}</span>
          </p>
        </div>
      )}
    </span>
  );
}
