import React from 'react';
import { 
  X, Shield, KeyRound, Mail, Phone, Building2, User, CheckCircle2, 
  ExternalLink, ArrowRight, Award, Lock
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface OrganigramNode {
  id: string;
  type: 'executive' | 'administration' | 'commission' | 'service' | 'agent';
  title: string;
  holder: string;
  matricule: string;
  niveau: number;
  role: 'reader' | 'editor' | 'admin';
  color: string;
  category: string;
  email: string;
  delegation_signature?: boolean;
  telephone?: string;
  suppleant?: string;
}

interface PositionProfileDrawerProps {
  node: OrganigramNode | null;
  onClose: () => void;
  onSelectNode?: (matricule: string) => void;
}

const NIVEAU_DESCRIPTIONS: Record<number, { title: string; desc: string; color: string }> = {
  0: { title: 'Niveau 0 · Invité / Démo Publique', desc: 'Consultation anonymisée de la démo publique. Aucun accès aux pièces internes régaliennes.', color: 'bg-[#ECE7DC] border-[#DDD7CB] text-[#4D4942]' },
  1: { title: 'Niveau 1 · Lecteur Sectoriel', desc: 'Conseiller municipal ou membre suppléant. Consultation des dossiers sans vote direct ni signature.', color: 'bg-[#ECE7DC] border-[#DDD7CB] text-[#171614]' },
  2: { title: 'Niveau 2 · Rédacteur / Instructeur ADS', desc: 'Instructeur ADS, comptable, gestionnaire CCAS. Instruction technique des dossiers Cerfa et rédaction des actes.', color: 'bg-[#E8F2EC] border-[#1E5A3B]/30 text-[#1E5A3B]' },
  3: { title: 'Niveau 3 · Chef de Service / Pôle', desc: 'Responsable Urbanisme, Travaux, Finances, Enfance. Validation technique, visa intermédiaire et ordonnancement.', color: 'bg-[#FAF3E7] border-[#945A14]/30 text-[#945A14]' },
  4: { title: 'Niveau 4 · Ordonnateur / Élu Délégué', desc: 'Maire, Adjoints au Maire délégués, Membres CAO. Visas politiques régaliens, arbitrages budgétaires et signature d’actes.', color: 'bg-[#ECE7DC] border-[#171614]/30 text-[#171614]' },
  5: { title: 'Niveau 5 · Administrateur Général / DGS', desc: 'Directeur Général des Services. Gestion intégrale du référentiel, clôture, révocation et scellement SHA-256.', color: 'bg-[#FBEBEA] border-[#A62A22]/30 text-[#A62A22]' }
};

export function PositionProfileDrawer({ node, onClose, onSelectNode }: PositionProfileDrawerProps) {
  if (!node) return null;

  const niveauInfo = NIVEAU_DESCRIPTIONS[node.niveau] || NIVEAU_DESCRIPTIONS[1];

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[420px] bg-[#FCFBF8] border-l border-[#DDD7CB] shadow-[0_12px_32px_rgba(23,22,20,0.12)] z-50 flex flex-col animate-in slide-in-from-right duration-200 text-[#171614]">
      {/* Header */}
      <div className="p-6 bg-[#FCFBF8] border-b border-[#DDD7CB] flex items-start justify-between relative">
        <div className="space-y-1.5 z-10">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-medium uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#ECE7DC] text-[#4D4942] border border-[#DDD7CB]">
              {node.category}
            </span>
            <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-[2px] bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB]">
              {node.matricule}
            </span>
          </div>
          <h2 className="text-lg font-bold leading-tight text-[#171614]">{node.title}</h2>
          <p className="text-xs font-medium text-[#706B62]">{node.holder}</p>
        </div>
        <button 
          onClick={onClose}
          className="text-[#706B62] hover:text-[#171614] p-1.5 rounded-[3px] hover:bg-[#ECE7DC] transition-colors border border-transparent hover:border-[#DDD7CB]"
          title="Fermer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs font-sans">
        {/* Responsibility Gauge (0 to 5) */}
        <div className="space-y-3 bg-[#FFFFFF] p-4 rounded-[4px] border border-[#DDD7CB]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#171614] flex items-center gap-1.5 uppercase tracking-wider">
              <Award className="w-4 h-4 text-[#945A14]" />
              Niveau Régalien Municipal
            </span>
            <span className="text-xs font-mono font-bold text-[#171614] bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
              {node.niveau} / 5
            </span>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-[#ECE7DC] h-2 rounded-[2px] overflow-hidden flex border border-[#DDD7CB]">
            {[1, 2, 3, 4, 5].map(step => (
              <div
                key={step}
                className={`flex-1 border-r border-[#DDD7CB] last:border-0 transition-all ${
                  step <= node.niveau ? 'bg-[#171614]' : 'bg-transparent'
                }`}
              />
            ))}
          </div>

          <div className="pt-2">
            <span className={`text-[11px] font-medium px-2.5 py-1 rounded-[2px] border inline-block ${niveauInfo.color}`}>
              {niveauInfo.title}
            </span>
            <p className="text-xs text-[#706B62] mt-2 leading-relaxed">
              {niveauInfo.desc}
            </p>
          </div>
        </div>

        {/* Identity & Contact */}
        <div className="space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
            Coordonnées Sécurisées RH
          </h3>
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-xs text-[#171614] bg-[#FFFFFF] p-3 rounded-[3px] border border-[#DDD7CB]">
              <Mail className="w-4 h-4 text-[#706B62] flex-shrink-0" />
              <span className="font-mono truncate">{node.email || 'Courriel non renseigné'}</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[#171614] bg-[#FFFFFF] p-3 rounded-[3px] border border-[#DDD7CB]">
              <Phone className="w-4 h-4 text-[#706B62] flex-shrink-0" />
              <span>{node.telephone || 'Téléphone non renseigné'}</span>
            </div>
          </div>
        </div>

        {/* Powers & Delegations */}
        <div className="space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
            Prérogatives & Contrôle d'Accès (ABAC / RBAC)
          </h3>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs p-3 rounded-[3px] bg-[#FFFFFF] border border-[#DDD7CB]">
              <span className="text-[#706B62]">Rôle Noyau Casbin :</span>
              <span className="font-mono font-medium uppercase text-[#171614] bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                {node.role}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs p-3 rounded-[3px] bg-[#FFFFFF] border border-[#DDD7CB]">
              <span className="text-[#706B62]">Délégation de Signature :</span>
              {node.delegation_signature ? (
                <span className="font-medium text-[#1E5A3B] flex items-center gap-1.5 bg-[#E8F2EC] px-2 py-0.5 rounded-[2px] border border-[#1E5A3B]/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Arrêté Municipal Actif
                </span>
              ) : (
                <span className="text-[#706B62] font-mono">Non habilité</span>
              )}
            </div>

            <div className="flex items-center justify-between text-xs p-3 rounded-[3px] bg-[#FFFFFF] border border-[#DDD7CB]">
              <span className="text-[#706B62]">Authentification Forte TOTP :</span>
              <span className="font-medium text-[#171614] flex items-center gap-1.5 bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                <Shield className="w-3.5 h-3.5 text-[#171614]" />
                Exigée Keycloak 26.8
              </span>
            </div>
          </div>
        </div>

        {/* Designated Substitute */}
        <div className="space-y-2 border-t border-[#DDD7CB] pt-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
            Suppléance & Continuité de Service
          </h3>
          <div className="p-3.5 bg-[#FFFFFF] border border-[#DDD7CB] rounded-[3px] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#171614]">
                Régime de Suppléance :
              </span>
              <span className="font-mono text-[#4D4942] text-[10px] bg-[#ECE7DC] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                Arrêté 2026-DEL
              </span>
            </div>
            <p className="text-[#706B62] leading-relaxed text-[11px]">
              En cas d'absence temporaire, les visas et paraphes sont délégués automatiquement avec la mention légale <em>« Pour l'ordonnateur en titre et par délégation »</em>.
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-end gap-2">
        <Button 
          variant="outline" 
          size="sm" 
          onClick={onClose} 
          className="w-full bg-[#FCFBF8] text-[#171614] font-medium border-[#DDD7CB] hover:bg-[#ECE7DC] rounded-[3px]"
        >
          Fermer la Fiche d'Habilitation
        </Button>
      </div>
    </div>
  );
}
