import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Search, 
  FileText, 
  CheckCircle2, 
  ShieldCheck, 
  ArrowLeft, 
  Printer, 
  QrCode,
  ExternalLink,
  Layers
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MandatMonogram } from '@/components/MandatMonogram';
import { generateQrMatrix, matrixToSvgPath } from '../workflow/validation/qrGenerator';
import { ClickToCopyRef } from '@/components/ClickToCopyRef';

interface PublicAct {
  ref: string;
  title: string;
  category: string;
  commission_id: string;
  publication_date: string;
  signed_by: string;
  applicant: string;
  status: string;
  content_excerpt: string;
}

export function formatFrenchDate(dateStr: string): string {
  if (!dateStr) return '';
  if (dateStr.includes('nov.') || dateStr.includes('déc.') || dateStr.includes('janv.') || dateStr.includes('févr.')) return dateStr;
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return `${day} ${months[monthIdx] || ''} ${parts[0]}`;
    }
    const slashParts = dateStr.split('/');
    if (slashParts.length === 3) {
      const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      const monthIdx = parseInt(slashParts[1], 10) - 1;
      const day = parseInt(slashParts[0], 10);
      return `${day} ${months[monthIdx] || ''} ${slashParts[2]}`;
    }
  } catch {}
  return dateStr;
}

const DEFAULT_PUBLIC_ACTS: PublicAct[] = [
  {
    ref: 'ARR-2026-019',
    title: 'Arrêté temporaire de circulation et de stationnement quai des Roseaux',
    category: 'Arrêté de voirie',
    commission_id: 'urbanisme_ports',
    publication_date: '22 nov. 2026',
    signed_by: 'Camille Rivel (Maire)',
    applicant: 'Morbihan Travaux Publics (Morbihan TP)',
    status: 'Publié & Exécutoire',
    content_excerpt: 'ARTICLE 1ER : La circulation et le stationnement sont temporairement réglementés quai des Roseaux du 23 au 28 novembre 2026 pour sécurisation des cales.\nARTICLE 2 : Déviation signalée par panneaux réglementaires.\nARTICLE 3 : Le présent arrêté est exécutoire et notifié au service départemental d’incendie et de secours.',
  },
  {
    ref: 'ARR-2026-012',
    title: 'Arrêté temporaire de circulation et de stationnement Rue de la Mairie',
    category: 'Arrêté de voirie',
    commission_id: 'urbanisme_ports',
    publication_date: '04 nov. 2026',
    signed_by: 'Camille Rivel (Maire)',
    applicant: 'Entreprise Ouest Réseaux · Brest',
    status: 'Publié & Exécutoire',
    content_excerpt: 'ARTICLE 1ER : La circulation est temporairement réglementée Rue de la Mairie du 10 au 14 novembre 2026 par alternat de feux tricolores.\nARTICLE 2 : Le stationnement de tout véhicule est interdit sur 50 mètres aux abords du chantier.\nARTICLE 3 : Le présent arrêté est exécutoire et notifié au chef de brigade de gendarmerie.',
  },
  {
    ref: 'DELIB-2026-025',
    title: 'Délibération · Décision Modificative n° 2 au Budget Principal 2026 (Nomenclature M57)',
    category: 'Délibération du conseil',
    commission_id: 'finances_rh',
    publication_date: '28 oct. 2026',
    signed_by: 'Camille Rivel (Maire)',
    applicant: 'Direction des Finances & Moyens',
    status: 'Publié & Exécutoire',
    content_excerpt: 'Le Conseil Municipal, après en avoir délibéré à l’unanimité des membres présents, approuve les ajustements budgétaires de fin d’exercice selon la nomenclature M57 pour l’exercice 2026.',
  },
  {
    ref: 'MP-2026-004',
    title: 'Marché Public · Complexe Sportif du Rivage (Lot 1 Couverture et Étanchéité)',
    category: 'Marché public',
    commission_id: 'finances_rh',
    publication_date: '15 oct. 2026',
    signed_by: 'Camille Rivel (Maire)',
    applicant: 'Société Ouest Couverture',
    status: 'Publié & Exécutoire',
    content_excerpt: 'Attribution du Lot 1 Couverture et Étanchéité du complexe du Rivage pour un montant de 89 400 € HT à la société Ouest Couverture. Imputation sur le budget principal d’investissement 2026.',
  },
  {
    ref: 'PC-2026-028',
    title: 'Permis de construire portant surélévation et isolation thermique Keramberg',
    category: 'Autorisation d’urbanisme',
    commission_id: 'urbanisme_ports',
    publication_date: '02 oct. 2026',
    signed_by: 'Paul CUEFF (Adjoint à l\'Urbanisme)',
    applicant: 'Demandeur particulier (Identité protégée RGPD)',
    status: 'Publié & Exécutoire',
    content_excerpt: 'Arrêté accordant le permis de construire n° PC-2026-028 pour la surélévation et isolation biosourcée d’une maison d’habitation, conforme aux prescriptions ABF et PLU.',
  },
];

export function PublicRegisterPage({ initialRef }: { initialRef?: string }) {
  const [selectedRef, setSelectedRef] = useState<string | null>(initialRef || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [acts, setActs] = useState<PublicAct[]>(DEFAULT_PUBLIC_ACTS);

  // Synchronisation avec l'URL hash
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/#\/registre-public\/?(.*)/);
      if (match && match[1]) {
        setSelectedRef(decodeURIComponent(match[1]));
      } else {
        setSelectedRef(null);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Tentative de récupération depuis l'API publique souveraine
  useEffect(() => {
    fetch('/api/v1/public/registre')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          // Double sécurité : filtrage strict de toute donnée CCAS
          const filtered = data
            .filter((a: any) => a.commission_id !== 'enfance_sociale' && a.commission_id !== 'commission-2' && !a.is_ccas_secret && !a.isConfidentialCCAS)
            .map((a: any) => ({
              ...a,
              publication_date: formatFrenchDate(a.publication_date || ''),
            }));
          setActs(filtered);
        }
      })
      .catch(() => {
        // En cas de mode hors ligne pur, on conserve les actes officiels par défaut
      });
  }, []);

  // Filtrage
  const filteredActs = useMemo(() => {
    return acts.filter(act => {
      // Sécurité absolue CCAS
      if (act.commission_id === 'enfance_sociale' || act.commission_id === 'commission-2' || (act as any).is_ccas_secret || (act as any).isConfidentialCCAS) return false;

      if (selectedCategory !== 'all') {
        if (!act.category.toLowerCase().includes(selectedCategory.toLowerCase())) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          act.ref.toLowerCase().includes(q) ||
          act.title.toLowerCase().includes(q) ||
          act.category.toLowerCase().includes(q) ||
          act.applicant.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [acts, selectedCategory, searchQuery]);

  const activeAct = useMemo(() => {
    if (!selectedRef) return null;
    return acts.find(a => a.ref.toUpperCase() === selectedRef.toUpperCase()) || null;
  }, [acts, selectedRef]);

  const activeActQrSvg = useMemo(() => {
    if (!activeAct) return null;
    const url = `${window.location.origin}/#/registre-public/${encodeURIComponent(activeAct.ref)}`;
    const matrix = generateQrMatrix(url);
    return matrixToSvgPath(matrix, 5);
  }, [activeAct]);

  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#171614] font-sans pb-16">
      
      {/* Header public unifié 56px max */}
      <header className="h-14 bg-[#FCFBF8] border-b border-[#DDD7CB] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-full flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <MandatMonogram size={20} />
            <span className="font-serif font-medium text-[#171614] text-sm tracking-tight truncate sm:hidden">
              Keravel-sur-Rive · Actes
            </span>
            <div className="hidden sm:flex items-center gap-2.5 min-w-0">
              <span className="font-serif font-medium text-[#171614] text-sm tracking-tight truncate">
                Keravel-sur-Rive
              </span>
              <span className="text-[#DDD7CB]">·</span>
              <span className="text-xs text-[#706B62] truncate">
                Registre des actes
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a 
              href="#/" 
              className="text-xs font-medium text-[#16379E] hover:underline px-2 py-1"
            >
              Espace agents
            </a>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 pt-6">

        {/* Détail d'un acte sélectionné ou 404 */}
        {selectedRef ? (
          activeAct ? (
            <div className="space-y-4 animate-in fade-in duration-150">
              <button
                onClick={() => {
                  setSelectedRef(null);
                  window.location.hash = '#/registre-public';
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171614] bg-[#FCFBF8] border border-[#DDD7CB] px-3 py-1.5 rounded-[4px] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Retour à la liste des actes</span>
              </button>

              {/* Document officiel pleine page (Le Registre) */}
              <div className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] p-6 sm:p-10 max-w-4xl mx-auto font-serif text-[#171614]">
                
                {/* Header République Française */}
                <div className="text-center border-b border-[#DDD7CB] pb-6 mb-6">
                  <h2 className="text-base font-semibold uppercase tracking-widest text-[#171614]">
                    RÉPUBLIQUE FRANÇAISE
                  </h2>
                  <p className="text-xs font-sans text-[#706B62] mt-1">
                    Département du Finistère · Ville de Keravel-sur-Rive
                  </p>
                  <p className="text-xs font-sans font-medium text-[#1E5A3B] mt-1.5 flex items-center justify-center gap-1.5">
                    <CheckCircle2 size={13} />
                    <span>ACTE CERTIFIÉ EXÉCUTOIRE & PUBLIÉ AU REGISTRE ÉLECTRONIQUE</span>
                  </p>
                </div>

                {/* Barre de références */}
                <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] p-4 font-sans text-xs grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                  <div>
                    <span className="text-[#706B62] font-semibold block text-[10px] uppercase">Référence officielle</span>
                    <ClickToCopyRef value={activeAct.ref} className="font-medium text-sm" />
                  </div>
                  <div>
                    <span className="text-[#706B62] font-semibold block text-[10px] uppercase">Catégorie</span>
                    <span className="font-medium text-[#171614]">{activeAct.category}</span>
                  </div>
                  <div>
                    <span className="text-[#706B62] font-semibold block text-[10px] uppercase">Date de publication</span>
                    <span className="font-medium text-[#171614]">{activeAct.publication_date}</span>
                  </div>
                  <div>
                    <span className="text-[#706B62] font-semibold block text-[10px] uppercase">Pétitionnaire / Objet</span>
                    <span className="font-medium text-[#171614]">{activeAct.applicant}</span>
                  </div>
                </div>

                {/* Titre */}
                <h3 className="text-base sm:text-lg font-serif font-normal text-[#171614] leading-snug mb-6">
                  {activeAct.title}
                </h3>

                {/* Corps de l'acte */}
                <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-[#171614] py-4 border-y border-[#DDD7CB]">
                  {activeAct.content_excerpt}
                </div>

                {/* Bloc Signature & QR Code d'authenticité */}
                <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 font-sans">
                  {/* QR Code vectoriel certifié */}
                  {activeActQrSvg && (
                    <div className="flex items-center gap-3 p-3 bg-[#FCFBF8] rounded-[2px] border border-[#DDD7CB]">
                      <svg
                        width={activeActQrSvg.totalSize}
                        height={activeActQrSvg.totalSize}
                        viewBox={`0 0 ${activeActQrSvg.totalSize} ${activeActQrSvg.totalSize}`}
                        className="w-16 h-16 shrink-0"
                        shapeRendering="crispEdges"
                      >
                        <rect width={activeActQrSvg.totalSize} height={activeActQrSvg.totalSize} fill="#FFFFFF" />
                        <path d={activeActQrSvg.path} fill="#171614" />
                      </svg>
                      <div className="text-[10px] text-[#706B62] space-y-0.5">
                        <p className="font-semibold text-[#171614]">Affichage légal vérifié</p>
                        <p>Scellé eIDAS / RGS**</p>
                        <p className="font-mono text-[9px]">{activeAct.ref}</p>
                      </div>
                    </div>
                  )}

                  {/* Mention légale du signataire */}
                  <div className="text-right space-y-1 sm:ml-auto">
                    <p className="text-xs text-[#706B62]">Fait en l'Hôtel de Ville de Keravel-sur-Rive</p>
                    <p className="font-medium text-[#4D4942] text-xs">Le Maire de Keravel-sur-Rive,</p>
                    <p className="text-xs font-semibold text-[#16379E] pt-2">{activeAct.signed_by}</p>
                    <p className="text-[10px] text-[#706B62] italic">
                      Certifié exécutoire par transmission préfectorale (@CTES)
                    </p>
                  </div>
                </div>

                {/* Actions : Imprimer */}
                <div className="mt-8 pt-4 border-t border-[#DDD7CB] flex justify-end font-sans">
                  <Button
                    onClick={() => window.print()}
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1.5 text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC] rounded-[4px] cursor-pointer"
                  >
                    <Printer size={14} />
                    <span>Imprimer cette décision officielle</span>
                  </Button>
                </div>

              </div>
            </div>
          ) : (
            <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-8 text-center max-w-xl mx-auto space-y-4 my-8">
              <h3 className="font-serif text-lg font-normal text-[#171614]">Acte introuvable ou non communicable</h3>
              <p className="text-xs text-[#706B62]">
                La référence demandée (« {selectedRef} ») n'existe pas dans le registre public ou fait l'objet d'un secret légal protégé (art. L. 226-13 du Code pénal / CASF).
              </p>
              <div>
                <a
                  href="#/registre-public"
                  onClick={() => setSelectedRef(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#171614] bg-[#F4F1EA] border border-[#DDD7CB] px-3.5 py-1.5 rounded-[4px] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Retour au registre</span>
                </a>
              </div>
            </div>
          )
        ) : (
          /* Liste des actes administratifs */
          <div className="space-y-5">
            
            {/* Bannière explicative sobre */}
            <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-[#171614]">
                  Publication électronique des actes de la Ville de Keravel-sur-Rive
                </h2>
                <p className="text-xs text-[#706B62] mt-0.5">
                  Conformément à l’article L. 2131-1 du Code Général des Collectivités Territoriales (CGCT).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs font-medium text-[#1E5A3B] bg-[#FCFBF8] px-3 py-1.5 rounded-[2px] border border-[#DDD7CB]">
                <ShieldCheck size={16} />
                <span>Registre certifié sans fuite de données personnelles</span>
              </div>
            </div>

            {/* Barre de recherche et filtres */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-[#706B62] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un arrêté, une délibération, un marché, une référence..."
                  className="w-full pl-9 pr-3 py-2 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] text-xs text-[#171614] placeholder:text-[#706B62] focus:outline-none focus:border-[#16379E]"
                />
              </div>

              {/* Catégories sobres (onglets plats) */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto text-xs shrink-0">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'arrêté', label: 'Arrêtés' },
                  { id: 'délibération', label: 'Délibérations' },
                  { id: 'marché', label: 'Marchés' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-[2px] text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                      selectedCategory === cat.id
                        ? 'bg-[#171614] text-[#FCFBF8]'
                        : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tableau / Liste sobre Civic Craft (divide-y, zéro card-in-card) */}
            <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden">
              <div className="divide-y divide-[#DDD7CB]">
                {filteredActs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#706B62]">
                    Aucun acte administratif ne correspond à votre recherche.
                  </div>
                ) : (
                  filteredActs.map((act) => (
                    <div
                      key={act.ref}
                      onClick={() => {
                        setSelectedRef(act.ref);
                        window.location.hash = `#/registre-public/${encodeURIComponent(act.ref)}`;
                      }}
                      className="p-4 sm:p-5 hover:bg-[#ECE7DC]/60 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <ClickToCopyRef value={act.ref} className="font-medium text-xs" />
                          <span className="text-[10px] px-2 py-0.5 rounded-[2px] font-mono text-[#706B62] bg-[#FCFBF8] border border-[#DDD7CB]">
                            {act.category}
                          </span>
                          <span className="text-xs text-[#DDD7CB]">·</span>
                          <span className="text-xs text-[#706B62]">
                            Publié le {act.publication_date}
                          </span>
                        </div>
                        <h3 className="text-xs sm:text-sm font-medium text-[#171614] group-hover:text-[#16379E] transition-colors leading-snug">
                          {act.title}
                        </h3>
                        <p className="text-[11px] text-[#706B62]">
                          {act.applicant} · {act.signed_by}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 sm:self-center shrink-0">
                        <span className="text-[11px] font-medium text-[#1E5A3B] flex items-center gap-1">
                          <CheckCircle2 size={13} />
                          <span>Exécutoire</span>
                        </span>
                        <span className="text-xs text-[#706B62] group-hover:text-[#16379E] group-hover:translate-x-0.5 transition-transform">
                          →
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Note de bas de page RGPD & CCAS */}
            <div className="text-center text-[11px] text-[#706B62] py-4">
              <p>
                Mairie de Keravel-sur-Rive · Commune fictive · Keravel-sur-Rive
              </p>
              <p className="text-[10px] text-[#706B62] mt-0.5">
                Conformément au RGPD et au Code de l'Action Sociale et des Familles, les décisions d'aide sociale (CCAS) et données privées font l'objet d'un secret légal strict et ne sont jamais publiées.
              </p>
            </div>

          </div>
        )}

      </main>
    </div>
  );
}
