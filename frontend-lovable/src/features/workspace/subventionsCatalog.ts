export interface SubventionAid {
  id: string;
  name: string;
  pole: 'Énergie & Transition' | 'Voirie & Équipements' | 'Numérique & IA' | 'Ruralité & Patrimoine';
  rate: string;
  ceiling: string;
  deadline: string;
  summary: string;
  requiredDocs: string[];
  promptDraft: string;
}

/**
 * National & regional local-authority grant programs indexed by Mandat IA
 * for executive KPI summaries and Copilot Studio drafting handoff.
 */
export const SUBVENTIONS_RADAR: SubventionAid[] = [
  {
    id: 'detr',
    name: 'DETR — Dotation d’Équipement des Territoires Ruraux',
    pole: 'Voirie & Équipements',
    rate: '20 % à 60 %',
    ceiling: 'Plafond 150 000 € / projet',
    deadline: 'Dépôt préfectoral annuel · Q1',
    summary: 'Soutien aux travaux de voirie communale, sécurité scolaire et accessibilité des ERP.',
    requiredDocs: ['Délibération du conseil municipal', 'Plan de financement HT', 'Attestation de non-commencement'],
    promptDraft:
      'Prépare un plan de financement DETR (40 %) pour la sécurisation du parvis scolaire et la reprise de voirie communale (95 000 € HT).',
  },
  {
    id: 'dsil',
    name: 'DSIL — Dotation de Soutien à l’Investissement Local',
    pole: 'Énergie & Transition',
    rate: 'Jusqu’à 50 %',
    ceiling: 'Projets structurants',
    deadline: 'Campagne Préfecture · Printemps',
    summary: 'Rénovation thermique des bâtiments publics, transition écologique et mise aux normes.',
    requiredDocs: ['Audit énergétique (> 40 % gain)', 'Devis estimatifs détaillés', 'Calendrier prévisionnel'],
    promptDraft:
      'Rédige une note de synthèse DSIL pour la rénovation thermique de l’école des Alizés (186 400 € HT, gain énergétique estimé à 44 %).',
  },
  {
    id: 'fonds-vert',
    name: 'Fonds Vert — Accélération transition écologique',
    pole: 'Énergie & Transition',
    rate: '30 % à 80 % (cumul plafonné)',
    ceiling: 'Selon gain carbone',
    deadline: 'Guichet continu · Démarches Simplifiées',
    summary: 'Rénovation énergétique des écoles, éclairage public LED, renaturation des cours d’école.',
    requiredDocs: ['Bilan carbone / étude thermique', 'Délibération ou délégation maire', 'Plan de masse'],
    promptDraft:
      'Monte la note d’opportunité Fonds Vert pour le passage en éclairage public LED et la désimperméabilisation du parvis.',
  },
  {
    id: 'territoires-ia',
    name: 'Territoires d’IA — Banque des Territoires',
    pole: 'Numérique & IA',
    rate: 'Jusqu’à 50 %',
    ceiling: 'Cofinancement outillage collectivités',
    deadline: 'Guichet national 2026',
    summary: 'Cofinancement d’outils numériques souverains d’aide à la décision, transcription PV et secrétariat.',
    requiredDocs: ['Diagnostic des besoins agents', 'Engagements RGPD / AI Act', 'Devis prestataire souverain'],
    promptDraft:
      'Prépare le dossier de demande de cofinancement Territoires d’IA à 50 % pour équiper le secrétariat de mairie et les services.',
  },
  {
    id: 'feder',
    name: 'FEDER — Fonds Européen de Développement Régional',
    pole: 'Énergie & Transition',
    rate: 'Jusqu’à 60 %',
    ceiling: 'Co-financement européen',
    deadline: 'Appels à projets Région',
    summary: 'Cofinancement européen de la rénovation énergétique publique, des mobilités douces et de la résilience littorale.',
    requiredDocs: ['Plan de financement HT + TVA', 'Note d’impact énergétique et territorial', 'Délibération d’engagement'],
    promptDraft:
      'Prépare un dossier de demande FEDER à 50 % pour le bouquet de rénovation énergétique des bâtiments communaux et les mobilités douces.',
  },
  {
    id: 'amenites',
    name: 'Dotation Aménités Rurales & Littoral',
    pole: 'Ruralité & Patrimoine',
    rate: 'Forfait territorial',
    ceiling: 'Selon classement communal',
    deadline: 'Attribution annuelle État',
    summary: 'Valorisation des espaces côtiers, sentiers littoraux, cales et patrimoine communal.',
    requiredDocs: ['Inventaire des zones protégées', 'Programme d’entretien pluriannuel'],
    promptDraft:
      'Prépare une note d’affectation de la dotation Aménités Rurales pour la préservation du sentier côtier et des cales municipales.',
  },
];
