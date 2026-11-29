import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Building2, UserCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MunicipalJoinSasModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function MunicipalJoinSasModal({ isOpen, onClose, onSuccess }: MunicipalJoinSasModalProps) {
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [poste, setPoste] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/organization/join-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux'
        },
        body: JSON.stringify({
          code_organisation: code.trim(),
          nom: nom.trim(),
          prenom: prenom.trim(),
          email: email.trim().toLowerCase(),
          poste_souhaite: poste.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Erreur lors de la soumission de la demande.');
      }

      setSuccess(true);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(err.message || 'Code confidentiel invalide ou service indisponible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#171614]/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className="bg-[#FCFBF8] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] max-w-md w-full p-6 border border-[#DDD7CB] space-y-5 text-[#171614]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#DDD7CB] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#ECE7DC] text-[#16379E] rounded-[2px] border border-[#DDD7CB]">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-serif font-medium text-[#171614]">
                Sas d'Enrôlement Municipal
              </h2>
              <p className="text-xs text-[#706B62]">
                Ville de Keravel-sur-Rive · Espace Sécurisé
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-[#706B62] hover:text-[#171614] font-medium p-1 rounded-[2px]"
          >
            ✕
          </button>
        </div>

        {success ? (
          <div className="space-y-4 py-3 text-center">
            <div className="w-10 h-10 bg-[#FCFBF8] border border-[#DDD7CB] text-[#1E5A3B] rounded-[2px] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-serif font-medium text-[#171614] text-base">Demande transmise avec succès</h3>
              <p className="text-xs text-[#4D4942]">
                Votre demande a été placée dans la file d'attente de la Direction Générale des Services (DGS). Vous recevrez confirmation de votre habilitation et commission d'affectation dès validation.
              </p>
            </div>
            <div className="p-3 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-xs text-[#171614] text-left flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-[#16379E] mt-0.5" />
              <span>
                N'oubliez pas d'enrôler votre application <strong>TOTP 2FA</strong> (FreeOTP ou Google Authenticator) pour sceller vos futures connexions.
              </span>
            </div>
            <Button onClick={onClose} className="w-full bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] rounded-[4px]">
              Fermer le Sas
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {error && (
              <div className="p-3 bg-[#FCFBF8] border border-[#A62A22] text-[#A62A22] rounded-[2px] flex items-center gap-2 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-mono uppercase text-[#706B62] mb-1">
                Code Confidentiel Municipal d'Adhésion :
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-2.5 text-[#706B62]" />
                <input
                  type="text"
                  required
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  placeholder="ex: KERAVEL-EXEMPLE"
                  className="w-full pl-9 pr-3 py-2 text-xs border border-[#DDD7CB] rounded-[2px] font-mono tracking-wider uppercase font-semibold text-[#171614] bg-[#FFFFFF] focus:outline-none focus:border-[#171614]"
                />
              </div>
              <p className="text-[10px] text-[#706B62] mt-1">
                Code délivré par la DGS ou le service des Ressources Humaines.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#706B62] mb-1">Nom :</label>
                <input
                  type="text"
                  required
                  value={nom}
                  onChange={e => setNom(e.target.value)}
                  placeholder="ex: DUPONT"
                  className="w-full p-2 text-xs border border-[#DDD7CB] rounded-[2px] uppercase text-[#171614] bg-[#FFFFFF] font-medium focus:outline-none focus:border-[#171614]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#706B62] mb-1">Prénom :</label>
                <input
                  type="text"
                  required
                  value={prenom}
                  onChange={e => setPrenom(e.target.value)}
                  placeholder="ex: Marie"
                  className="w-full p-2 text-xs border border-[#DDD7CB] rounded-[2px] capitalize text-[#171614] bg-[#FFFFFF] font-medium focus:outline-none focus:border-[#171614]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-[#706B62] mb-1">
                Courriel Professionnel (@keravel-sur-rive.example.invalid) :
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="prenom.nom@keravel-sur-rive.example.invalid"
                className="w-full p-2 text-xs border border-[#DDD7CB] rounded-[2px] text-[#171614] bg-[#FFFFFF] font-medium focus:outline-none focus:border-[#171614]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-[#706B62] mb-1">
                Poste ou Mandat Municipal :
              </label>
              <input
                type="text"
                required
                value={poste}
                onChange={e => setPoste(e.target.value)}
                placeholder="ex: Instructeur Droit des Sols, Adjoint..."
                className="w-full p-2 text-xs border border-[#DDD7CB] rounded-[2px] text-[#171614] bg-[#FFFFFF] font-medium focus:outline-none focus:border-[#171614]"
              />
            </div>

            <div className="p-3 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] text-xs text-[#4D4942] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1E5A3B] flex-shrink-0 mt-0.5" />
              <span>
                <strong>Sécurité renforcée :</strong> La validation humaine par la DGS est requise avant tout déblocage d'accès aux dossiers des commissions.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#DDD7CB]">
              <Button 
                type="button" 
                variant="outline" 
                onClick={onClose} 
                disabled={loading}
                className="text-[#4D4942] border-[#DDD7CB] hover:bg-[#ECE7DC] font-medium rounded-[2px] text-xs"
              >
                Annuler
              </Button>
              <Button type="submit" disabled={loading} className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] font-medium rounded-[4px] text-xs shadow-none">
                {loading ? 'Vérification...' : 'Soumettre ma Demande'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
