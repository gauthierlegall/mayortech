import React, { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coins,
  Copy,
  Download,
  FileText,
  Landmark,
  Lock,
  MessageSquare,
  Printer,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LEGAL_CITATIONS, type LegalCitation } from './legalCitations';
import { LegalCitationBadge } from './LegalCitationBadge';
import { useWorkspace } from './context';
import { workflowPresentation } from '../workflow/workflow-presentation.mjs';
import { SUBVENTIONS_RADAR, type SubventionAid } from './subventionsCatalog';

export type { SubventionAid };

export interface CopilotExpert {
  id: string;
  label: string;
  pole: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  defaultPrompt: string;
  analysisText: string;
  citationIds: string[];
  structuredTitle: string;
  structuredHeader: string;
  visas: string[];
  considerants: string[];
  articles: string[];
  checklist: string[];
}

export const COPILOT_EXPERTS: CopilotExpert[] = [
  {
    id: 'deliberation',
    label: 'Rédacteur de délibérations',
    pole: 'Conseil & Secrétariat',
    icon: Landmark,
    defaultPrompt:
      'Prépare le projet de délibération attribuant 23 700 € de subventions 2027 aux associations communales sur une enveloppe votée de 28 000 €.',
    analysisText:
      'Projet structuré avec 3 visas réglementaires, contrôle du seuil de conventionnement à 23 000 € et imputation budgétaire au chapitre 65. Trois demandes restent subordonnées au dépôt du bilan et du RIB.',
    citationIds: ['cgct-l2121-29', 'loi-2000-321-art10'],
    structuredTitle: 'PROJET DE DÉLIBÉRATION · CONSEIL MUNICIPAL',
    structuredHeader: 'Objet : Attribution des subventions aux associations locales (exercice 2027)',
    visas: [
      'Vu le Code général des collectivités territoriales, notamment son article L. 2121-29 ;',
      'Vu la loi n° 2000-321 du 12 avril 2000 relative aux droits des citoyens dans leurs relations avec les administrations, article 10 ;',
      'Vu le budget primitif 2027 adopté par délibération du conseil municipal ;',
    ],
    considerants: [
      'Considérant les demandes transmises par 7 associations communales et l’avis favorable de la commission vie associative réunie pour examen des dossiers ;',
      'Considérant que 3 dossiers nécessitent la transmission préalable des pièces comptables manquantes avant mandatement ;',
    ],
    articles: [
      'Article 1er : Attribue les subventions de fonctionnement figurant au tableau annexé pour un montant global de 23 700 € sur l’enveloppe de 28 000 €.',
      'Article 2 : Subordonne le versement des subventions aux associations dont le dossier reste incomplet à la production du RIB, des statuts et du bilan certifié.',
      'Article 3 : Impute la dépense correspondante au chapitre 65 (article 65748) du budget principal 2027.',
      'Article 4 : Autorise Mme le Maire à signer les conventions d’objectifs et les actes d’exécution afférents.',
    ],
    checklist: [
      'Vérifier les références exactes des visas et la date de réunion de la commission.',
      'Contrôler l’imputation budgétaire M57 au chapitre 65 et la disponibilité des crédits.',
      'Confirmer le seuil de convention obligatoire (> 23 000 € par bénéficiaire).',
    ],
  },
  {
    id: 'juridique',
    label: 'Juridique CGCT & Légalité',
    pole: 'Direction Générale',
    icon: Scale,
    defaultPrompt:
      'Quelles sont les obligations de convocation et de note de synthèse pour une commune de 3 500 habitants et plus ?',
    analysisText:
      'À partir de 3 500 habitants, le délai minimal de convocation passe de 3 à 5 jours francs (hors jour d’envoi et jour de séance) et une note explicative de synthèse devient obligatoire sur chaque affaire soumise à délibération.',
    citationIds: ['cgct-l2121-12', 'cgct-l2121-11', 'cgct-l2121-25'],
    structuredTitle: 'NOTE DE SÉCURITÉ JURIDIQUE · CGCT',
    structuredHeader: 'Objet : Régularité de la convocation et prévention du vice de procédure',
    visas: [
      'Code général des collectivités territoriales : articles L. 2121-11 et L. 2121-12 ;',
      'Ordonnance n° 2021-1310 : articles L. 2121-15 et L. 2121-25 ;',
    ],
    considerants: [
      'L’omission de la note explicative de synthèse dans les communes de 3 500 habitants et plus expose la délibération à l’annulation pour vice substantiel.',
      'En cas d’urgence déclarée, le délai peut être abrégé par le maire sans descendre au-dessous d’un jour franc.',
    ],
    articles: [
      'Point 1 : Envoyer la convocation écrite et l’ordre du jour au minimum 5 jours francs avant la séance (ou 3 jours francs sous 3 500 habitants).',
      'Point 2 : Joindre systématiquement une note de synthèse précisant le contexte, les motifs et l’impact financier.',
      'Point 3 : Afficher et publier en ligne la liste des délibérations dans la semaine suivant la séance.',
    ],
    checklist: [
      'Contrôler si le règlement intérieur fixe un délai supérieur au minimum légal.',
      'Conserver la preuve d’envoi datée (messagerie ou portail élus) pour le contrôle de légalité.',
      'Vérifier la mention de l’urgence dans le procès-verbal si le délai est abrégé.',
    ],
  },
  {
    id: 'pv',
    label: 'Procès-verbal L.2121-15',
    pole: 'Séances du Conseil',
    icon: FileText,
    defaultPrompt:
      'Structure un projet de procès-verbal conforme à l’article L. 2121-15 à partir des présences et des scrutins du conseil.',
    analysisText:
      'Mise en forme conforme à la réforme de publicité des actes : mention du quorum en exercice, nom du secrétaire de séance, teneur synthétique des débats et décompte nominatif des scrutins (Pour / Contre / Abstention / NPPV).',
    citationIds: ['cgct-l2121-15', 'cgct-l2121-17'],
    structuredTitle: 'PROJET DE PROCÈS-VERBAL · SÉANCE DU CONSEIL',
    structuredHeader: 'Cadre : Article L. 2121-15 du CGCT · Soumis à approbation en séance suivante',
    visas: [
      'Séance ouverte sous la présidence de Mme Camille Rivel, Maire de Keravel-sur-Rive ;',
      'Quorum vérifié : majorité des membres en exercice présents en séance ;',
    ],
    considerants: [
      'Le présent projet restitue la liste des délibérations examinées, les interventions synthétisées et le résultat détaillé de chaque vote.',
    ],
    articles: [
      'Délibération n° 1 : Approbation du budget primitif et affectation des résultats — Adoptée à la majorité.',
      'Délibération n° 2 : Rénovation énergétique de l’école des Alizés (Lot 2 CVC) — Adoptée.',
      'Clôture de séance : Le procès-verbal sera arrêté au commencement de la prochaine séance puis publié sous forme électronique dans la semaine.',
    ],
    checklist: [
      'Relire les noms exacts des présents, pouvoirs (1 maximum par mandataire) et absents excusés.',
      'Rapprocher les chiffres des scrutins (Pour / Contre / Abstention / NPPV L.2131-11).',
      'Ne publier qu’après approbation en séance suivante et signature du maire et du secrétaire.',
    ],
  },
  {
    id: 'marches',
    label: 'Marchés publics CCTP/CAO',
    pole: 'Commande Publique',
    icon: ShieldCheck,
    defaultPrompt:
      'Prépare le rapport d’analyse et les critères pondérés pour un marché de travaux CVC de 142 500 € HT en procédure adaptée.',
    analysisText:
      'Rédaction appuyée sur le Code de la commande publique (MAPA) : pondération valeur technique (55 %) / prix (35 %) / performance environnementale (10 %), points de vigilance sur les sous-critères et la traçabilité de notation.',
    citationIds: ['ccp-l2123-1', 'cgct-l2121-29'],
    structuredTitle: 'FICHE ANALYSE · COMMANDE PUBLIQUE (MAPA)',
    structuredHeader: 'Dossier : Lot 2 CVC · École des Alizés · Montant estimé : 142 500 € HT',
    visas: [
      'Code de la commande publique : article L. 2123-1 (procédure adaptée) ;',
      'Règlement de la consultation et CCTP approuvés ;',
    ],
    considerants: [
      'Considérant l’analyse comparative des 3 offres régulières et conformes reçues dans les délais sur le profil d’acheteur ;',
    ],
    articles: [
      'Critère 1 — Valeur technique & délais d’exécution (55 pts) : phasage hors temps scolaire détaillé.',
      'Critère 2 — Prix des prestations (35 pts) : comparaison sur DQE / BPU normalisé sans offre anormalement basse.',
      'Critère 3 — Performance énergétique & gestion des déchets (10 pts) : bilan acoustique et garanties.',
    ],
    checklist: [
      'Vérifier la cohérence des notes attribuées dans le procès-verbal d’analyse des offres.',
      'Contrôler l’attestation de régularité fiscale/sociale avant notification.',
      'Préparer la transmission au contrôle de légalité et la notification aux candidats évincés.',
    ],
  },
  {
    id: 'finances',
    label: 'Finances M57 & Subventions',
    pole: 'Budget & Aides',
    icon: Coins,
    defaultPrompt:
      'Synthétise le montage financier DETR / DSIL / Fonds Vert pour la rénovation thermique de l’école communale (186 400 € HT).',
    analysisText:
      'Plan de financement consolidé en M57 respectant la règle de cumul maximal de 80 % d’aides publiques (autofinancement minimal de 20 %). Dossier prêt pour instruction préfectorale.',
    citationIds: ['cgct-l2121-29', 'loi-2000-321-art10'],
    structuredTitle: 'NOTE DE MONTAGE FINANCIER · SUBVENTIONS',
    structuredHeader: 'Projet : Rénovation thermique groupe scolaire · Coût estimatif : 186 400 € HT',
    visas: [
      'Plan pluriannuel d’investissement (PPI) communal — Chapitre 21 / Opération École ;',
      'Circulaires préfectorales DETR / DSIL et cahier des charges Fonds Vert ;',
    ],
    considerants: [
      'Le gain énergétique estimé après audit dépasse 40 % sur les consommations de chauffage, rendant l’opération éligible en priorité.',
    ],
    articles: [
      'Coût total HT : 186 400 € · Aide Fonds Vert / DSIL sollicitée (40 %) : 74 560 €.',
      'Complément DETR / Département sollicité (30 %) : 55 920 € · Total aides (70 %) : 130 480 €.',
      'Autofinancement communal (30 %) : 55 920 € inscrit en section d’investissement.',
    ],
    checklist: [
      'Joindre impérativement l’attestation de non-commencement d’exécution avant signature des devis.',
      'Vérifier les dates limites de dépôt sur Démarches Simplifiées auprès de la préfecture.',
      'Confirmer l’inscription au budget principal M57 avant engagement.',
    ],
  },
  {
    id: 'urbanisme',
    label: 'Urbanisme, PLU & ADS',
    pole: 'Pôle Technique',
    icon: Building2,
    defaultPrompt:
      'Vérifie les délais légaux de complétude et la consultation ABF pour un permis de construire en zone protégée.',
    analysisText:
      'Contrôle sous délai impératif d’un mois (Art. R. 423-22) : toute demande de pièce manquante suspend le délai jusqu’à réception complète sous 3 mois (rejet tacite à défaut).',
    citationIds: ['urbanisme-r423-22', 'cgct-l2121-29'],
    structuredTitle: 'FICHE INSTRUCTION ADS · URBANISME',
    structuredHeader: 'Procédure : Permis de construire Cerfa 13406*12 · Secteur ABF',
    visas: [
      'Code de l’urbanisme : articles R. 423-1, R. 423-22 et R. 423-38 ;',
      'Plan Local d’Urbanisme (Zone UB) & périmètre monument historique ;',
    ],
    considerants: [
      'L’absence de notification de pièces manquantes dans le mois suivant le dépôt rend le dossier réputé complet.',
    ],
    articles: [
      'Étape 1 (J+0 à J+30) : Vérification PCMI1 à PCMI6 et notification de majoration de délai (ABF).',
      'Étape 2 : Consultations parallèles CTM voirie/réseaux (SLA 8 j) et ABF (SLA 15 j).',
      'Étape 3 : Rédaction de l’arrêté motivé et transmission au contrôle de légalité.',
    ],
    checklist: [
      'Valider l’exhaustivité des pièces avant l’échéance du 1er mois.',
      'Vérifier les prescriptions architecturales de l’ABF (couverture ardoise, recul).',
    ],
  },
  {
    id: 'courrier',
    label: 'Courrier administré & Mairie',
    pole: 'Relation Citoyen',
    icon: MessageSquare,
    defaultPrompt:
      'Rédige une réponse claire et motivée à un riverain concernant la réglementation temporaire de circulation rue des Roseaux.',
    analysisText:
      'Réponse courtoise, juridiquement motivée, précisant les dates d’alternat, les déviations et les contacts de proximité du Centre Technique Municipal.',
    citationIds: ['cgct-l2121-29', 'cgct-l2121-25'],
    structuredTitle: 'PROJET DE RÉPONSE ADMINISTRÉ · MAIRIE',
    structuredHeader: 'Objet : Travaux de voirie et arrêté de circulation — Quai des Roseaux',
    visas: ['Arrêté municipal de voirie en vigueur ;'],
    considerants: [
      'Les interventions sur le réseau pluvial imposent une régulation temporaire par alternat afin de garantir la sécurité des usagers et des riverains.',
    ],
    articles: [
      'Calendrier confirmé : intervention maintenue du lundi au vendredi de 8h30 à 17h00, réouverture de la voie le week-end.',
      'Accès riverains et secours préservés en permanence ; collecte des déchets assurée aux jours habituels.',
    ],
    checklist: [
      'Confirmer les dates exactes avec le responsable du CTM avant envoi.',
      'Vérifier la signature de l’élu délégué aux travaux ou du maire.',
    ],
  },
  {
    id: 'anonymisation',
    label: 'Anonymisation & RGPD',
    pole: 'Conformité & Publication',
    icon: Lock,
    defaultPrompt:
      'Contrôle les mentions nominatives à masquer avant mise en ligne d’un arrêté ou d’une délibération sociale.',
    analysisText:
      'Contrôle de publication : les actes d’aides individuelles du CCAS relèvent du secret professionnel (art. 226-13 Code pénal) et ne doivent jamais être publiés nominativement.',
    citationIds: ['cp-l226-13', 'cgct-l2121-25'],
    structuredTitle: 'RAPPORT DE CONTRÔLE RGPD & PUBLICATION',
    structuredHeader: 'Analyse : Anonymisation avant affichage et mise en ligne',
    visas: [
      'Code pénal, article 226-13 et Code de l’action sociale et des familles ;',
      'Ordonnance n° 2021-1310 sur la publicité des actes ;',
    ],
    considerants: [
      'Toute donnée permettant d’identifier un bénéficiaire d’aide sociale ou une donnée médicale doit être strictement écartée de la diffusion publique.',
    ],
    articles: [
      'Masquage appliqué : noms propres des tiers, adresses personnelles exactes, coordonnées bancaires et situations familiales.',
      'Diffusion : registre public anonymisé ou mention « Acte non publiable · Secret L.226-13 ».',
    ],
    checklist: [
      'Relire les annexes et tableaux PDF pour s’assurer qu’aucun nom résiduel n’y figure.',
      'Conserver la version complète exclusivement au registre interne sécurisé.',
    ],
  },
];

interface RoutinePreset {
  id: string;
  label: string;
  expertId: string;
  prompt: string;
}

const ROUTINE_PRESETS: RoutinePreset[] = [
  {
    id: 'subventions-delib',
    label: 'Délibération subventions 2027 (visas + art.)',
    expertId: 'deliberation',
    prompt: COPILOT_EXPERTS[0].defaultPrompt,
  },
  {
    id: 'delais-conseil',
    label: 'Contrôle convocation ≥ 3 500 hab. (L.2121-12)',
    expertId: 'juridique',
    prompt: COPILOT_EXPERTS[1].defaultPrompt,
  },
  {
    id: 'pv-seance',
    label: 'Structurer le procès-verbal L.2121-15',
    expertId: 'pv',
    prompt: COPILOT_EXPERTS[2].defaultPrompt,
  },
];

export function SubventionRadarPanel({
  onSelectForDraft,
}: {
  onSelectForDraft: (aid: SubventionAid) => void;
}) {
  const [selectedPole, setSelectedPole] = useState<string>('Tous');
  const poles = ['Tous', 'Énergie & Transition', 'Voirie & Équipements', 'Numérique & IA', 'Ruralité & Patrimoine'];
  const visibleAids =
    selectedPole === 'Tous'
      ? SUBVENTIONS_RADAR
      : SUBVENTIONS_RADAR.filter((item) => item.pole === selectedPole);

  return (
    <section className="space-y-4" aria-label="Radar des subventions et financements">
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#171614]">
            Radar Subventions & Co-financements (DETR · DSIL · Fonds Vert · Territoires d’IA · FEDER)
          </h2>
          <p className="text-xs text-[#4D4942] mt-0.5">
            Veille indicative des guichets actifs : vérifiez la compatibilité et lancez la préparation du dossier en 1 clic.
          </p>
        </div>
        <div role="group" aria-label="Filtrer par pôle de subvention" className="flex flex-wrap gap-1.5">
          {poles.map((pole) => {
            const active = selectedPole === pole;
            return (
              <button
                key={pole}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedPole(pole)}
                className={`px-2.5 py-1 rounded-[3px] border text-xs cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#171614] text-[#FCFBF8] border-[#171614] font-medium'
                    : 'bg-[#FFFFFF] text-[#4D4942] border-[#DDD7CB] hover:bg-[#ECE7DC]'
                }`}
              >
                {pole}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleAids.map((aid) => (
          <article
            key={aid.id}
            className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#F4F1EA] text-[#4D4942] border border-[#DDD7CB]">
                  {aid.pole}
                </span>
                <span className="text-[11px] font-mono font-semibold text-[#1E5A3B] bg-[#EEF5F1] px-2 py-0.5 rounded-[2px]">
                  {aid.rate}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#171614]">{aid.name}</h3>
              <p className="text-xs text-[#4D4942] leading-relaxed">{aid.summary}</p>
              <div className="text-[11px] font-mono text-[#706B62] flex flex-wrap gap-x-3 gap-y-1">
                <span>Plafond : {aid.ceiling}</span>
                <span>·</span>
                <span>Échéance : {aid.deadline}</span>
              </div>
              <div className="pt-1">
                <p className="text-[10px] font-mono uppercase text-[#706B62] mb-1">Pièces attendues</p>
                <ul className="flex flex-wrap gap-1 list-none p-0 m-0">
                  {aid.requiredDocs.map((doc) => (
                    <li
                      key={doc}
                      className="text-[10px] px-2 py-0.5 rounded-[2px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#4D4942]"
                    >
                      {doc}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 border-t border-[#DDD7CB] flex items-center justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => onSelectForDraft(aid)}
                className="text-xs bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] rounded-[4px] cursor-pointer"
              >
                <Sparkles size={13} className="mr-1.5" aria-hidden="true" />
                Préparer la note dans l’Atelier IA
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

interface CopilotHistoryItem {
  id: string;
  expertId: string;
  expertLabel: string;
  prompt: string;
  at: string;
}

const CORPUS_SCOPE_LABELS: Record<'all' | 'cgct' | 'internal', string> = {
  all: 'Droit en vigueur + Dossiers',
  cgct: 'Codes CGCT / CCP',
  internal: 'Commune Keravel-sur-Rive',
};

const RGPD_MASK_RULES: Array<[RegExp, string]> = [
  [
    /Camille Rivel|Nora Delvaux|Émile Varenne|Françoise Morvan|Jean-Luc Tanguy|Yannick Morvan|Paul Cueff|Aline Farel/gi,
    '[NOM ANONYMISÉ]',
  ],
  [/Quai des Roseaux|Rue des Roseaux/gi, '[ADRESSE ANONYMISÉE]'],
  [/Keravel-sur-Rive/gi, '[COMMUNE ANONYMISÉE]'],
];

function applyRgpdMask(text: string, anonymized: boolean): string {
  if (!anonymized) {
    return text;
  }
  return RGPD_MASK_RULES.reduce(
    (acc, [pattern, replacement]) => acc.replace(pattern, replacement),
    text,
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveExpertPreview(
  expert: CopilotExpert,
  activeAid: SubventionAid | null,
  submittedPrompt: string | null,
  corpusScope: 'all' | 'cgct' | 'internal',
  anonymized: boolean,
): CopilotExpert {
  let resolved: CopilotExpert = expert;
  if (activeAid && expert.id === 'finances') {
    resolved = {
      ...expert,
      analysisText: `Montage ciblé pour « ${activeAid.name} » (${activeAid.pole}, taux ${activeAid.rate}) : dossier aligné avec le calendrier « ${activeAid.deadline} » et respectant le plafond de 80 % d’aides publiques (autofinancement communal ≥ 20 %).`,
      structuredTitle: `NOTE DE MONTAGE FINANCIER · ${activeAid.pole.toUpperCase()}`,
      structuredHeader: `${activeAid.name} · Taux indicatif : ${activeAid.rate} · ${activeAid.ceiling}`,
      visas: [
        'Vu le Code général des collectivités territoriales, notamment son article L. 2121-29 ;',
        `Vu les modalités d’attribution du guichet « ${activeAid.name} » (${activeAid.deadline}) ;`,
        'Vu le Plan pluriannuel d’investissement (PPI) et le budget M57 de la commune ;',
      ],
      considerants: [
        `Considérant l’objet du programme : ${activeAid.summary}`,
        `Considérant l’intérêt communal du projet et la nécessité de sécuriser l’autofinancement avant engagement de travaux ;`,
      ],
      articles: [
        `Objet du dossier : ${activeAid.promptDraft}`,
        `Taux et plafond indicatifs : ${activeAid.rate} (${activeAid.ceiling}).`,
        `Pièces justificatives requises : ${activeAid.requiredDocs.join(' · ')}.`,
      ],
      checklist: [
        ...activeAid.requiredDocs.map((doc) => `Joindre et vérifier la pièce : ${doc}.`),
        'Conserver l’attestation de non-commencement avant tout bon de commande ou devis signé.',
      ],
    };
  }

  const trimmedPrompt = submittedPrompt?.trim() || '';
  const hasCustomPrompt =
    trimmedPrompt.length > 0 && trimmedPrompt !== expert.defaultPrompt.trim();

  if (hasCustomPrompt) {
    resolved = {
      ...resolved,
      analysisText: `${resolved.analysisText} Demande intégrée : « ${trimmedPrompt} » (périmètre : ${CORPUS_SCOPE_LABELS[corpusScope]}).`,
      articles: [`Objet spécifique instruit : ${trimmedPrompt}`, ...resolved.articles],
    };
  } else if (corpusScope !== 'all') {
    resolved = {
      ...resolved,
      analysisText: `${resolved.analysisText} Périmètre documentaire actif : ${CORPUS_SCOPE_LABELS[corpusScope]}.`,
    };
  }

  if (!anonymized) {
    return resolved;
  }

  return {
    ...resolved,
    analysisText: applyRgpdMask(resolved.analysisText, true),
    structuredTitle: applyRgpdMask(resolved.structuredTitle, true),
    structuredHeader: applyRgpdMask(resolved.structuredHeader, true),
    visas: resolved.visas.map((v) => applyRgpdMask(v, true)),
    considerants: resolved.considerants.map((c) => applyRgpdMask(c, true)),
    articles: resolved.articles.map((a) => applyRgpdMask(a, true)),
  };
}

export function CopilotStudio({
  initialExpertId,
  injectedPrompt,
  injectedAid,
}: {
  initialExpertId?: string;
  injectedPrompt?: string;
  injectedAid?: SubventionAid | null;
}) {
  const { session, bootstrap } = useWorkspace();
  const canSimulate = workflowPresentation(session, bootstrap?.access) === 'simulation';

  const [selectedExpertId, setSelectedExpertId] = useState<string>(() => {
    const match = COPILOT_EXPERTS.find((e) => e.id === initialExpertId);
    return match ? match.id : COPILOT_EXPERTS[0].id;
  });

  const baseExpert = COPILOT_EXPERTS.find((e) => e.id === selectedExpertId) || COPILOT_EXPERTS[0];
  const [activeAid, setActiveAid] = useState<SubventionAid | null>(() => injectedAid || null);
  const [prompt, setPrompt] = useState<string>(() => injectedPrompt || baseExpert.defaultPrompt);
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(() => injectedPrompt || null);
  const [corpusScope, setCorpusScope] = useState<'all' | 'cgct' | 'internal'>('all');
  const [anonymized, setAnonymized] = useState(false);
  const [rightTab, setRightTab] = useState<'preview' | 'citations' | 'checklist'>('preview');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [runCount, setRunCount] = useState(1);
  const [historyRuns, setHistoryRuns] = useState<CopilotHistoryItem[]>(() =>
    injectedPrompt
      ? [
          {
            id: 'init',
            expertId: baseExpert.id,
            expertLabel: baseExpert.label,
            prompt: injectedPrompt,
            at: 'À l’instant',
          },
        ]
      : [],
  );

  const expert = resolveExpertPreview(baseExpert, activeAid, submittedPrompt, corpusScope, anonymized);

  const recordHistory = (targetExpert: CopilotExpert, nextPrompt: string) => {
    const cleanPrompt = nextPrompt.trim();
    if (!cleanPrompt) {
      return;
    }
    const at = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    setHistoryRuns((prev) => {
      const deduped = prev.filter(
        (item) => !(item.expertId === targetExpert.id && item.prompt === cleanPrompt),
      );
      return [
        {
          id: `${targetExpert.id}-${Date.now()}`,
          expertId: targetExpert.id,
          expertLabel: targetExpert.label,
          prompt: cleanPrompt,
          at,
        },
        ...deduped,
      ].slice(0, 5);
    });
  };

  useEffect(() => {
    if (initialExpertId && COPILOT_EXPERTS.some((e) => e.id === initialExpertId)) {
      setSelectedExpertId(initialExpertId);
      if (!injectedPrompt) {
        const target = COPILOT_EXPERTS.find((e) => e.id === initialExpertId)!;
        setPrompt(target.defaultPrompt);
        setSubmittedPrompt(null);
      }
    }
  }, [initialExpertId, injectedPrompt]);

  useEffect(() => {
    setActiveAid(injectedAid || null);
    if (injectedPrompt) {
      const target =
        (initialExpertId && COPILOT_EXPERTS.find((e) => e.id === initialExpertId)) || baseExpert;
      setPrompt(injectedPrompt);
      setSubmittedPrompt(injectedPrompt);
      recordHistory(target, injectedPrompt);
      setRunCount((c) => c + 1);
    }
  }, [injectedPrompt, injectedAid]);

  const chooseExpert = (next: CopilotExpert, customPrompt?: string) => {
    const effectivePrompt = customPrompt || next.defaultPrompt;
    setSelectedExpertId(next.id);
    setActiveAid(null);
    setPrompt(effectivePrompt);
    setSubmittedPrompt(customPrompt || null);
    if (customPrompt) {
      recordHistory(next, customPrompt);
    }
    setRunCount((c) => c + 1);
  };

  const citations: LegalCitation[] = expert.citationIds
    .map((id) => LEGAL_CITATIONS[id])
    .filter((item): item is LegalCitation => Boolean(item));

  const buildMarkdown = () =>
    [
      `# ${expert.structuredTitle}`,
      expert.structuredHeader,
      '',
      '## Visas',
      ...expert.visas.map((v) => `- ${v}`),
      '',
      '## Considérants',
      ...expert.considerants.map((c) => `- ${c}`),
      '',
      '## Dispositif',
      ...expert.articles.map((a) => `- ${a}`),
      '',
      '## Points de relecture humaine obligatoires',
      ...expert.checklist.map((item) => `- [ ] ${item}`),
    ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdown());
      toast.success('Projet d’acte copié dans le presse-papiers.');
    } catch {
      toast.error('Impossible de copier le texte.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([buildMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `projet-${expert.id}${anonymized ? '-rgpd' : ''}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Projet exporté en Markdown.');
  };

  const handleDownloadDoc = () => {
    const html = [
      '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">',
      `<title>${escapeHtml(expert.structuredTitle)}</title>`,
      '<style>body{font-family:Georgia,"Times New Roman",serif;color:#171614;max-width:740px;margin:32px auto;line-height:1.55;}h1{font-size:16px;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #DDD7CB;padding-bottom:8px;}h2{font-size:13px;font-family:sans-serif;margin-top:18px;color:#4D4942;}.meta{font-family:sans-serif;font-size:12px;color:#4D4942;margin-bottom:16px;}.visas p{font-style:italic;}</style>',
      '</head><body>',
      `<h1>${escapeHtml(expert.structuredTitle)}</h1>`,
      `<p class="meta">${escapeHtml(expert.structuredHeader)}${anonymized ? ' · Version anonymisée RGPD' : ''}</p>`,
      '<h2>Visas</h2><div class="visas">',
      ...expert.visas.map((v) => `<p>${escapeHtml(v)}</p>`),
      '</div><h2>Considérants</h2>',
      ...expert.considerants.map((c) => `<p>${escapeHtml(c)}</p>`),
      '<h2>Dispositif</h2>',
      ...expert.articles.map((a) => `<p>${escapeHtml(a)}</p>`),
      '<h2>Points de relecture humaine obligatoires</h2><ul>',
      ...expert.checklist.map((item) => `<li>${escapeHtml(item)}</li>`),
      '</ul></body></html>',
    ].join('');
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `projet-${expert.id}${anonymized ? '-rgpd' : ''}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Projet exporté en document Word (.doc).');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)_370px] gap-4 items-start">
      {/* Colonne gauche : Experts Métier & Routines */}
      <aside className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-3 space-y-4" aria-label="Experts métier et routines">
        <div className="space-y-1.5">
          <h2 className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] px-1">
            Experts métier ({COPILOT_EXPERTS.length})
          </h2>
          <div className="space-y-1">
            {COPILOT_EXPERTS.map((item) => {
              const Icon = item.icon;
              const active = item.id === expert.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseExpert(item)}
                  className={`w-full text-left p-2 rounded-[4px] border flex items-start gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F4F1EA] border-[#171614] text-[#171614]'
                      : 'bg-[#FFFFFF] border-transparent hover:bg-[#ECE7DC] text-[#171614]'
                  }`}
                >
                  <Icon
                    size={14}
                    className={`mt-0.5 shrink-0 ${active ? 'text-[#171614]' : 'text-[#706B62]'}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold leading-tight">{item.label}</span>
                    <span className="block text-[10px] text-[#706B62] mt-0.5">{item.pole}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {historyRuns.length > 0 && (
          <div className="pt-3 border-t border-[#DDD7CB] space-y-1.5">
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] px-1 flex items-center gap-1">
              <Clock size={12} aria-hidden="true" />
              Historique récent
            </h3>
            <div className="space-y-1">
              {historyRuns.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedExpertId(item.expertId);
                    setActiveAid(null);
                    setPrompt(item.prompt);
                    setSubmittedPrompt(item.prompt);
                    setRunCount((c) => c + 1);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-[3px] bg-[#F4F1EA] hover:bg-[#ECE7DC] border border-[#DDD7CB] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-[#706B62]">
                    <span className="truncate">{item.expertLabel}</span>
                    <span className="shrink-0">{item.at}</span>
                  </div>
                  <p className="text-[11px] text-[#171614] truncate mt-0.5">{item.prompt}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Colonne centrale : Corpus, Garde-fou, Pipeline & Prompt */}
      <section className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 space-y-4" aria-label="Espace de préparation assistée">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDD7CB]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#706B62] mr-1">Corpus :</span>
            {(
              [
                { id: 'all', label: 'Droit en vigueur + Dossiers' },
                { id: 'cgct', label: 'Codes CGCT / CCP' },
                { id: 'internal', label: 'Commune Keravel-sur-Rive' },
              ] as const
            ).map((scope) => (
              <button
                key={scope.id}
                type="button"
                aria-pressed={corpusScope === scope.id}
                onClick={() => setCorpusScope(scope.id)}
                className={`px-2 py-1 rounded-[3px] border text-[11px] cursor-pointer transition-colors ${
                  corpusScope === scope.id
                    ? 'bg-[#171614] text-[#FCFBF8] border-[#171614] font-medium'
                    : 'bg-[#FFFFFF] text-[#4D4942] border-[#DDD7CB] hover:bg-[#ECE7DC]'
                }`}
              >
                {scope.label}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#FAF3E7] border border-[#945A14]/35 text-[11px] font-medium text-[#945A14]">
            <ShieldCheck size={13} aria-hidden="true" />
            Confirmation systématique · L’IA prépare, l’agent valide
          </span>
        </div>

        {/* Formulaire prompt */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = prompt.trim();
            if (!trimmed) {
              toast.error('Veuillez saisir une demande avant de lancer l’analyse.');
              return;
            }
            setSubmittedPrompt(trimmed);
            recordHistory(expert, trimmed);
            setRunCount((c) => c + 1);
            toast.success('Analyse et projet mis à jour avec citations sourcées.');
          }}
          className="space-y-2"
        >
          <label htmlFor="copilot-studio-prompt" className="text-xs font-semibold text-[#171614] block">
            Demande adressée à l’expert « {expert.label} »
          </label>
          <div className="flex flex-col gap-2">
            <textarea
              id="copilot-studio-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full min-h-[82px] px-3 py-2 rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-xs text-[#171614] leading-relaxed"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs px-4 cursor-pointer"
              >
                <Send size={13} className="mr-1.5" aria-hidden="true" />
                Préparer le projet
              </Button>
            </div>
          </div>
        </form>

        {/* Pipeline transparent d'étapes IA */}
        <div className="bg-[#F4F1EA] border border-[#DDD7CB] rounded-[4px] p-3 space-y-2" aria-label="Étapes de préparation">
          <div className="flex items-center justify-between text-[11px] text-[#706B62] font-mono">
            <span>PIPELINE DE PRÉPARATION · EXÉCUTION #{runCount}</span>
            <span>Périmètre : {corpusScope === 'all' ? 'Mixte' : corpusScope === 'cgct' ? 'Textes officiels' : 'Interne'}</span>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 list-none p-0 m-0 text-xs">
            {[
              '1. Exploration du corpus sélectionné',
              '2. Vérification articles en vigueur',
              '3. Structuration réglementaire du projet',
            ].map((stepLabel) => (
              <li
                key={stepLabel}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-[3px] bg-[#FFFFFF] border border-[#DDD7CB] text-[#171614]"
              >
                <CheckCircle2 size={14} className="text-[#1E5A3B] shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-snug">{stepLabel}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Réponse synthétique avec citations cliquables */}
        <article className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[4px] p-4 space-y-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171614]">
              <Sparkles size={14} className="text-[#4D4942]" aria-hidden="true" />
              Synthèse de préparation — {expert.label}
            </span>
            <span className="text-[10px] font-mono text-[#706B62] whitespace-nowrap shrink-0">
              Sources vérifiables ci-dessous
            </span>
          </div>
          <p className="text-xs text-[#171614] leading-relaxed">{expert.analysisText}</p>
          {citations.length > 0 && (
            <div className="pt-2 border-t border-[#DDD7CB] flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#706B62] font-medium">Références citées :</span>
              {citations.map((cit, idx) => (
                <LegalCitationBadge key={cit.id} citation={cit} index={idx + 1} />
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Colonne droite : Aperçu structuré, Citations & Checklist Secrétariat Général */}
      <aside className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] flex flex-col overflow-visible" aria-label="Panneau de révision et contrôle">
        <div role="tablist" aria-label="Vues du panneau droit" className="grid grid-cols-3 border-b border-[#DDD7CB] bg-[#F4F1EA] text-[11px] rounded-t-[3px] overflow-hidden">
          {(
            [
              { id: 'preview', label: 'Aperçu structuré' },
              { id: 'citations', label: `Citations (${citations.length})` },
              { id: 'checklist', label: 'Points à relire' },
            ] as const
          ).map((tab) => {
            const selected = rightTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setRightTab(tab.id)}
                className={`py-2.5 px-2 font-medium cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#FCFBF8] text-[#171614] border-b-2 border-[#171614]'
                    : 'text-[#706B62] hover:text-[#171614]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 space-y-3 text-xs max-h-[540px] overflow-y-auto">
          {rightTab === 'preview' && (
            <div className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[3px] p-4 space-y-3 font-serif text-[#171614]">
              <div className="border-b border-[#DDD7CB] pb-2 font-sans space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                    {expert.structuredTitle}
                  </p>
                  <button
                    type="button"
                    aria-pressed={anonymized}
                    onClick={() => setAnonymized((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] border text-[10px] font-medium cursor-pointer transition-colors ${
                      anonymized
                        ? 'bg-[#171614] text-[#FCFBF8] border-[#171614]'
                        : 'bg-[#F4F1EA] text-[#171614] border-[#DDD7CB] hover:bg-[#ECE7DC]'
                    }`}
                  >
                    <ShieldCheck size={11} aria-hidden="true" />
                    Anonymiser RGPD
                  </button>
                </div>
                <p className="text-xs font-semibold text-[#171614]">{expert.structuredHeader}</p>
                {anonymized && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#E8F3EC] border border-[#1E5A3B]/25 text-[10px] font-medium text-[#1E5A3B]">
                    Version anonymisée RGPD
                  </span>
                )}
              </div>
              <div className="space-y-1 text-[11.5px] italic text-[#4D4942]">
                {expert.visas.map((v) => (
                  <p key={v}>{v}</p>
                ))}
              </div>
              <div className="space-y-1 text-[11.5px]">
                {expert.considerants.map((c) => (
                  <p key={c}>{c}</p>
                ))}
              </div>
              <div className="space-y-1.5 pt-2 border-t border-[#DDD7CB] text-xs leading-relaxed">
                {expert.articles.map((a) => (
                  <p key={a}>{a}</p>
                ))}
              </div>
              <p className="text-[10px] font-sans text-[#706B62] italic pt-2 border-t border-[#DDD7CB]">
                Document préparatoire généré sur exemples locaux : relecture et visa humain obligatoires avant transmission.
              </p>
            </div>
          )}

          {rightTab === 'citations' && (
            <div className="space-y-3">
              {citations.map((cit, idx) => (
                <div key={cit.id} className="bg-[#FFFFFF] border border-[#DDD7CB] rounded-[4px] p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-[#171614]">
                      [{idx + 1}] {cit.article}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[#EEF5F1] text-[#1E5A3B] text-[10px] font-semibold">
                      <CheckCircle2 size={10} aria-hidden="true" />
                      {cit.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#706B62]">{cit.code}</p>
                  <blockquote className="text-xs text-[#171614] bg-[#F4F1EA] border-l-2 border-[#171614] px-2.5 py-2 m-0 leading-relaxed">
                    « {cit.excerpt} »
                  </blockquote>
                  <p className="text-[11px] text-[#4D4942] flex items-center gap-1">
                    <BookOpenCheck size={12} className="text-[#4D4942] shrink-0" aria-hidden="true" />
                    <span>{cit.scopeNote}</span>
                  </p>
                </div>
              ))}
            </div>
          )}

          {rightTab === 'checklist' && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#171614] flex items-center gap-1.5">
                <ClipboardCheck size={14} className="text-[#945A14]" aria-hidden="true" />
                À faire relire par le Secrétariat Général
              </p>
              <div className="space-y-2">
                {expert.checklist.map((item, idx) => {
                  const key = `${expert.id}-${idx}`;
                  const checked = Boolean(checkedItems[key]);
                  return (
                    <label
                      key={key}
                      className={`flex items-start gap-2 p-2.5 rounded-[4px] border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EEF5F1] border-[#1E5A3B]/40 text-[#1E5A3B]'
                          : 'bg-[#FFFFFF] border-[#DDD7CB] text-[#171614]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="mt-0.5"
                      />
                      <span className="text-xs leading-snug">{item}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[#DDD7CB] bg-[#F4F1EA] rounded-b-[3px] flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-1.5 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopy()}
              className="px-2.5 gap-1.5 text-xs justify-center bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC]"
            >
              <Copy size={12} aria-hidden="true" />
              Copier
            </Button>
            <details className="relative w-full">
              <summary className="list-none h-8 px-2.5 rounded-[6px] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-xs font-medium text-[#171614] flex items-center justify-center gap-1.5 cursor-pointer select-none">
                <Download size={12} aria-hidden="true" />
                <span>Exporter ▾</span>
              </summary>
              <div className="absolute bottom-full right-0 mb-1.5 w-44 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] shadow-[0_8px_24px_rgba(23,22,20,0.1)] p-1 z-30 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    handleDownloadDoc();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[2px] text-left text-[#171614] hover:bg-[#ECE7DC] flex items-center gap-2 cursor-pointer"
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    handleDownload();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[2px] text-left text-[#171614] hover:bg-[#ECE7DC] flex items-center gap-2 cursor-pointer"
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    window.print();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[2px] text-left text-[#171614] hover:bg-[#ECE7DC] flex items-center gap-2 cursor-pointer"
                >
                  <Printer size={12} aria-hidden="true" />
                  <span>Imprimer</span>
                </button>
              </div>
            </details>
          </div>
          <Button asChild size="sm" className="w-full justify-center text-xs bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8]">
            <a href={canSimulate ? '#/workflows?launch=1' : '#/workflows'}>
              <Send size={12} className="mr-1.5" aria-hidden="true" />
              Lancer dans le Parapheur
            </a>
          </Button>
        </div>
      </aside>
    </div>
  );
}
