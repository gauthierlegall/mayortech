import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface ClickToCopyRefProps {
  value: string;
  label?: string;
  kind?: 'reference' | 'fingerprint';
  className?: string;
}

export function ClickToCopyRef({ value, label, kind = 'reference', className = '' }: ClickToCopyRefProps) {
  const [feedback, setFeedback] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const visibleLabel = label || value;
  const copyLabel = kind === 'fingerprint' ? 'Copier l’empreinte' : 'Copier la référence';
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!value) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement('textarea');
        const button = e.currentTarget;
        textarea.value = value;
        document.body.appendChild(textarea);
        try {
          textarea.select();
          if (!document.execCommand('copy')) throw new Error('Clipboard unavailable');
        } finally {
          textarea.remove();
          button.focus({preventScroll: true});
        }
      }
      setFeedback('Copié');
    } catch {
      setFeedback('Copie impossible');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback(''), 2500);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copyLabel}
      aria-label={`${copyLabel} ${visibleLabel}`}
      className={`inline-flex min-h-6 items-center gap-1.5 font-mono text-xs text-[#171614] hover:text-[#16379E] hover:bg-[#ECE7DC] px-1.5 py-0.5 rounded-[2px] transition-colors cursor-pointer select-all border border-transparent hover:border-[#DDD7CB] group ${className}`}
    >
      <span>{visibleLabel}</span>
      {feedback === 'Copié' ? (
        <Check aria-hidden="true" size={11} className="text-[#1E5A3B]" strokeWidth={1.4} />
      ) : (
        <Copy aria-hidden="true" size={11} className="text-[#706B62] opacity-60 group-hover:opacity-100 transition-opacity" strokeWidth={1.4} />
      )}
      <span role="status" className="font-sans text-[11px]">{feedback}</span>
    </button>
  );
}
