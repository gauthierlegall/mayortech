import React, { useState, useEffect } from 'react';
import { 
  UserCheck, 
  Calendar, 
  ShieldCheck, 
  AlertCircle, 
  X, 
  CheckCircle2, 
  Clock, 
  ArrowRight,
  UserX
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

interface AbsenceDelegationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDelegationChange?: (active: boolean, delegateName: string) => void;
}

export function AbsenceDelegationModal({
  isOpen,
  onClose,
  onDelegationChange
}: AbsenceDelegationModalProps) {
  const [isActive, setIsActive] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('mayortech_absence_delegation');
      return stored ? JSON.parse(stored).active : false;
    } catch {
      return false;
    }
  });

  const [startDate, setStartDate] = useState('2026-11-20');
  const [endDate, setEndDate] = useState('2026-11-27');
  const [delegate, setDelegate] = useState('Valérie LE GUEN · Adjointe à l’Urbanisme & Travaux');
  const [scope, setScope] = useState('all');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('mayortech_absence_delegation');
      if (stored) {
        const parsed = JSON.parse(stored);
        setIsActive(parsed.active);
        if (parsed.delegate) setDelegate(parsed.delegate);
      }
    } catch {}
  }, [isOpen]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSave = async () => {
    setIsSubmitting(true);
    const data = {
      active: isActive,
      startDate,
      endDate,
      delegate,
      scope,
      titulaire: 'Camille Rivel (Maire)'
    };

    if (isActive) {
      try {
        const res = await fetch('/api/v1/municipal/delegations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Travaux',
          },
          credentials: 'same-origin',
          body: JSON.stringify({
            titulaire_id: 'dominique-cap',
            suppleant_id: delegate.toLowerCase().includes('valérie') ? 'valerie-le-guen' : 'loic-kerbrat',
            scope: scope || 'all',
            start_date: startDate,
            end_date: endDate,
            arrete_reference: 'ARR-2026-DEL-001',
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || `Erreur serveur (${res.status})`);
        }
      } catch (err: any) {
        toast.error(`Échec d'enregistrement de la délégation : ${err.message || 'Erreur réseau'}`);
        setIsSubmitting(false);
        return;
      }
    }

    try {
      localStorage.setItem('mayortech_absence_delegation', JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('mayortech:delegation-changed', { detail: data }));
    } catch {}

    if (onDelegationChange) {
      onDelegationChange(isActive, delegate);
    }

    if (isActive) {
      toast.success(`Délégation de signature activée vers ${delegate.split('·')[0].trim()} jusqu’au ${endDate}.`);
    } else {
      toast.info('Suppléance désactivée. Vous reprenez la signature directe de vos dossiers.');
    }

    setIsSubmitting(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-[2px] bg-[#ECE7DC] text-[#171614] flex items-center justify-center border border-[#DDD7CB]">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#171614] leading-snug">
                Déclarer une absence & Suppléant
              </h3>
              <p className="text-xs text-[#706B62]">
                Délégation temporaire de signature et d'approbation d'actes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-xs">
          {/* Main Toggle */}
          <div className="p-4 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#171614] text-xs">
                Activer la suppléance de visa
              </div>
              <p className="text-[#706B62] text-[11px] mt-0.5">
                Transfère automatiquement les dossiers en attente à votre suppléant(e).
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-[#ECE7DC] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#DDD7CB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#16379E]"></div>
            </label>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                Date de début
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] text-xs font-mono focus:outline-none focus:border-[#16379E]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                Date de fin (inclus)
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] text-xs font-mono focus:outline-none focus:border-[#16379E]"
                />
              </div>
            </div>
          </div>

          {/* Delegate selection */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
              Suppléant(e) désigné(e)
            </label>
            <select
              value={delegate}
              onChange={(e) => setDelegate(e.target.value)}
              className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-[#171614] text-xs font-medium focus:outline-none focus:border-[#16379E] cursor-pointer"
            >
              <option value="Valérie LE GUEN · Adjointe à l’Urbanisme & Travaux">
                Valérie LE GUEN · Adjointe à l’Urbanisme & Travaux
              </option>
              <option value="Camille Rivel · Maire de Keravel-sur-Rive">
                Camille Rivel · Maire de Keravel-sur-Rive
              </option>
              <option value="Erwan KERVELLA · Chef des Services Techniques (CTM)">
                Erwan KERVELLA · Chef des Services Techniques (CTM)
              </option>
            </select>
          </div>

          {/* Scope selection */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
              Périmètre de délégation
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`p-2.5 rounded-[2px] border text-left transition-colors cursor-pointer ${
                  scope === 'all'
                    ? 'border-[#171614] bg-[#ECE7DC] text-[#171614] font-medium'
                    : 'border-[#DDD7CB] bg-[#FCFBF8] text-[#4D4942]'
                }`}
              >
                <div className="text-xs">Tous les circuits</div>
                <div className="text-[10px] text-[#706B62] mt-0.5">Arrêtés, Permis ADS & Marchés</div>
              </button>

              <button
                type="button"
                onClick={() => setScope('emergency_only')}
                className={`p-2.5 rounded-[2px] border text-left transition-colors cursor-pointer ${
                  scope === 'emergency_only'
                    ? 'border-[#171614] bg-[#ECE7DC] text-[#171614] font-medium'
                    : 'border-[#DDD7CB] bg-[#FCFBF8] text-[#4D4942]'
                }`}
              >
                <div className="text-xs">Urgences SLA &lt; 24h</div>
                <div className="text-[10px] text-[#706B62] mt-0.5">Dossiers critiques uniquement</div>
              </button>
            </div>
          </div>

          {/* Notice */}
          <div className="p-3 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] text-[11px] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1E5A3B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Un arrêté municipal portant subdélégation temporaire sera automatiquement annexé aux visas émis par votre suppléant(e) pendant cette période.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs font-medium text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[4px]"
          >
            Annuler
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium rounded-[4px]"
          >
            {isActive ? 'Activer la suppléance' : 'Enregistrer'}
          </Button>
        </div>
      </div>
    </div>
  );
}
