export interface ValidationStep {
  id: string;
  label: string;
  role: string;
  actor: string;
  status: 'completed' | 'active' | 'upcoming' | 'rejected' | 'returned';
  signedAt?: string;
  comment?: string;
  sha256?: string;
}

export interface ValidationDocument {
  name: string;
  size: string;
  type: string;
  badge?: string;
}

export interface ValidationAuditEntry {
  timestamp: string;
  author: string;
  role: string;
  action: 'depot' | 'visa' | 'renvoi' | 'refus' | 'scellement';
  comment: string;
  sha256?: string;
  stepName: string;
}

export interface ValidationDossier {
  id: string;
  title: string;
  circuitType: 'permis' | 'arrete' | 'marche' | 'deliberation';
  circuitLabel: string;
  commissionId?: string;
  isConfidentialCCAS?: boolean;
  confidentialBadge?: string;
  applicant: string;
  applicantAddress?: string;
  createdAt: string;
  slaDeadline: string;
  slaStatus: 'ok' | 'warning' | 'overdue';
  priority: 'normal' | 'urgent';
  currentStepIndex: number;
  status: 'pending' | 'signed' | 'rejected' | 'returned';
  steps: ValidationStep[];
  documents: ValidationDocument[];
  auditTrail: ValidationAuditEntry[];
  previewArticle: string;
  documentExcerpt?: string;
  isEditedInReview?: boolean;
  editVersion?: string;
  returnFeedback?: {
    initialReason: string;
    agentResponse: string;
    changedParagraph?: string;
  };
  originalArticle?: string;
  anonymizedArticle?: string;
  anonymizedSha256?: string;
  isAnonymizedForPublish?: boolean;
  amountHt?: number;
  delegationRuleApplied?: string;
  isLegalSuspended?: boolean;
  suspendedAt?: string;
  suspensionReason?: string;
  isTacitApproaching?: boolean;
  daysRemaining?: number;
  tacitDeadline?: string;
  legalStatusNotice?: string;
  templateVariables?: Record<string, string>;
  isPublishedToPublicRegister?: boolean;
}

export const INITIAL_DOSSIERS: ValidationDossier[] = [
  {
    id: 'PC-2026-042',
    title: 'Permis de Construire · Extension & Toiture Ardoise Les Hauts-du-Pont',
    circuitType: 'permis',
    circuitLabel: 'Permis de Construire (ADS)',
    commissionId: 'commission-3',
    applicant: 'Sacha VAREC',
    applicantAddress: '14 Chemin des Hauts-du-Pont · Keravel-sur-Rive',
    createdAt: '17/11/2026 à 10:15',
    slaDeadline: '17/02/2027',
    slaStatus: 'ok',
    priority: 'urgent',
    isLegalSuspended: false,
    legalStatusNotice: 'Délai légal d’instruction avec ABF : 3 mois · Échéance : 17/02/2027',
    currentStepIndex: 3, // 0: Agent, 1: CTM, 2: DGS, 3: Maire
    status: 'pending',
    steps: [
      {
        id: 'step-agent',
        label: 'Agent instructeur',
        role: 'Instructeur ADS · Pôle Urbanisme',
        actor: 'Maël Rivaz',
        status: 'completed',
        signedAt: '18/11/2026 à 14:20',
        comment: 'Dossier complet et pièces conformes au PLU en zone UB.',
        sha256: '4e9f1a8b2d7c03e5a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
      {
        id: 'step-ctm',
        label: 'Chef Services Techniques',
        role: 'Responsable CTM & Réseaux',
        actor: 'Émile Varenne',
        status: 'completed',
        signedAt: '19/11/2026 à 09:45',
        comment: 'Avis technique favorable pour raccordement eaux pluviales et voirie communale.',
        sha256: '8c3b2e5f1a9d47c6a51d2890b0e9142f360987c53d10a24f0c8e2b7a9143d2e1',
      },
      {
        id: 'step-dgs',
        label: 'Direction Générale (DGS)',
        role: 'Arbitrage Régalien & Légalité',
        actor: 'Nora Delvaux (DGS)',
        status: 'completed',
        signedAt: '20/11/2026 à 08:30',
        comment: 'Visa de légalité régalien accordé sans réserve. Transmis à M. le Maire pour signature.',
        sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      },
      {
        id: 'step-maire',
        label: 'Maire de Keravel-sur-Rive',
        role: 'Signature Arrêté Municipal',
        actor: 'Camille Rivel (Maire)',
        status: 'active',
      },
    ],
    documents: [
      { name: 'Cerfa_13406_12_Signe.pdf', size: '1.8 Mo', type: 'Formulaire Cerfa 13406*12', badge: 'Déposé 17/11/2026' },
      { name: 'PCMI2_Plan_de_masse_cote.pdf', size: '3.4 Mo', type: 'Plan de masse 3D', badge: 'Conforme PLU' },
      { name: 'PCMI3_Plan_en_coupe_terrain.pdf', size: '2.1 Mo', type: 'Plan en coupe', badge: 'Art. R.431-10' },
      { name: 'PCMI4_Notice_descriptive_materiaux.pdf', size: '1.2 Mo', type: 'Notice architecturale', badge: 'Ardoise naturelle' },
      { name: 'PCMI5_Plans_facades_toitures.pdf', size: '2.8 Mo', type: 'Plans façades et toitures', badge: 'Art. R.431-10' },
      { name: 'Avis_Patrimoine_ABF_Favorable.pdf', size: '840 Ko', type: 'Avis ABF', badge: 'ABF Favorable' },
    ],
    auditTrail: [
      {
        timestamp: '17/11/2026 · 10:15',
        author: 'Guichet ADS Keravel-sur-Rive',
        role: 'Guichetier ADS',
        action: 'depot',
        stepName: 'Dépôt & Enregistrement',
        comment: 'Dépôt Cerfa 13406*12 horodaté au guichet unique de la mairie. Récépissé délivré.',
      },
      {
        timestamp: '18/11/2026 · 14:20',
        author: 'Maël Rivaz',
        role: 'Instructrice ADS',
        action: 'visa',
        stepName: 'Contrôle de complétude',
        comment: 'Instruction réglementaire favorable. Délai légal 3 mois avec consultation ABF (art. R.423-24). Pièces PCMI2, PCMI3, PCMI4 et PCMI5 complètes.',
        sha256: '4e9f1a8b2d7c03e5a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
      {
        timestamp: '19/11/2026 · 09:45',
        author: 'Émile Varenne',
        role: 'Responsable CTM',
        action: 'visa',
        stepName: 'Avis technique CTM',
        comment: 'Capacité de desserte pluviale validée. Pas d’empiètement sur le domaine public communal.',
        sha256: '8c3b2e5f1a9d47c6a51d2890b0e9142f360987c53d10a24f0c8e2b7a9143d2e1',
      },
      {
        timestamp: '20/11/2026 · 08:30',
        author: 'Nora Delvaux (DGS)',
        role: 'Direction Générale (DGS)',
        action: 'visa',
        stepName: 'Visa de légalité DGS',
        comment: 'Visa de légalité régalien accordé sans réserve. Dossier conforme au PLU et aux avis obligatoires.',
        sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      },
    ],
    previewArticle: 'ARTICLE 1ER : Les travaux déclarés sous le formulaire Cerfa 13406*12 numéro PC-2026-042 portant sur la rénovation de toiture en ardoise naturelle et extension de 38 m² sont AUTORISÉS, sous réserve du strict respect des prescriptions de l’Architecte des Bâtiments de France (ABF).\n\nARTICLE 2 : Les eaux pluviales devront impérativement être infiltrées à la parcelle conformément au schéma directeur d’assainissement et au PLU de Keravel-sur-Rive.\n\nARTICLE 3 : VOIES ET DÉLAIS DE RECOURS — La présente décision peut faire l’objet d’un recours gracieux auprès du Maire ou d’un recours contentieux devant le Tribunal Administratif de Rennes dans un délai de deux mois à compter de son affichage sur le terrain et en mairie. Le tribunal administratif peut être saisi au moyen de l’application informatique « Télérecours citoyens » (www.telerecours.fr).\n\nARTICLE 4 : Le présent arrêté sera affiché en mairie et sur le terrain d’assiette pendant une durée continue de deux mois, et télétransmis au représentant de l’État dans le département au titre du contrôle de légalité (@CTES).',
    originalArticle: 'ARTICLE 1ER : Les travaux déclarés sous le formulaire Cerfa 13406*12 numéro PC-2026-042 portant sur la rénovation de toiture en bac acier et extension de 32 m² sont AUTORISÉS, sous réserve du respect des prescriptions de l’Architecte des Bâtiments de France.\n\nARTICLE 2 : Les eaux pluviales devront être infiltrées à la parcelle.\n\nARTICLE 3 : VOIES ET DÉLAIS DE RECOURS — La présente décision peut faire l’objet d’un recours gracieux auprès du Maire ou d’un recours contentieux devant le Tribunal Administratif de Rennes dans un délai de deux mois à compter de son affichage. Télérecours citoyens accessible sur www.telerecours.fr.\n\nARTICLE 4 : Le présent arrêté sera affiché en mairie et télétransmis au contrôle de légalité (@CTES).',
    isEditedInReview: true,
    editVersion: 'v1.1',
  },
  {
    id: 'ARR-2026-019',
    title: 'Arrêté Municipal · Réglementation Temporaire Voirie Quai des Roseaux',
    circuitType: 'arrete',
    circuitLabel: 'Arrêté de Voirie & Police',
    commissionId: 'commission-3',
    applicant: 'Morbihan Travaux Publics (Morbihan TP)',
    applicantAddress: 'Quai des Roseaux · Keravel-sur-Rive',
    createdAt: '18/11/2026 à 15:40',
    slaDeadline: '28/11/2026',
    slaStatus: 'warning',
    priority: 'urgent',
    isTacitApproaching: true,
    daysRemaining: 6,
    tacitDeadline: '28/11/2026',
    legalStatusNotice: 'J-6 avant décision tacite (28 nov. 2026)',
    currentStepIndex: 1, // Chef CTM
    status: 'pending',
    steps: [
      {
        id: 'step-agent',
        label: 'Agent instructeur',
        role: 'Agent Voirie Communale',
        actor: 'Yvan RONVEL',
        status: 'completed',
        signedAt: '19/11/2026 à 08:30',
        comment: 'Plan de signalisation et déviation vérifiés.',
        sha256: '7b2a9e4d1c8f30b5a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
      {
        id: 'step-ctm',
        label: 'Chef Services Techniques',
        role: 'Responsable CTM & Voirie',
        actor: 'Émile Varenne',
        status: 'active',
      },
      {
        id: 'step-dgs',
        label: 'Direction Générale (DGS)',
        role: 'Contrôle Légalité',
        actor: 'Nora Delvaux (DGS)',
        status: 'upcoming',
      },
      {
        id: 'step-maire',
        label: 'Maire de Keravel-sur-Rive',
        role: 'Signature Arrêté',
        actor: 'Camille Rivel (Maire)',
        status: 'upcoming',
      },
    ],
    documents: [
      { name: 'Projet_Arrete_Quai_Roseaux.pdf', size: '620 Ko', type: 'Arrêté voirie', badge: 'Projet légal' },
      { name: 'Plan_Deviation_Vehicules.pdf', size: '2.1 Mo', type: 'Schéma circulation', badge: 'Validé Police' },
    ],
    auditTrail: [
      {
        timestamp: '18/11/2026 · 15:40',
        author: 'Guichet Voirie Keravel-sur-Rive',
        role: 'Agent Accueil',
        action: 'depot',
        stepName: 'Dépôt demande de voirie',
        comment: 'Demande d’arrêté pour réfection et confortement du Quai des Roseaux.',
      },
      {
        timestamp: '19/11/2026 · 08:30',
        author: 'Yvan RONVEL',
        role: 'Agent Voirie',
        action: 'visa',
        stepName: 'Instruction technique voirie',
        comment: 'Balisage et feux tricolores temporaires validés.',
        sha256: '7b2a9e4d1c8f30b5a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
    ],
    previewArticle: 'ARTICLE 1ER : La circulation sur le Quai des Roseaux sera régulée par alternat par feux tricolores du 24 novembre au 28 novembre 2026.\n\nARTICLE 2 : Le stationnement de tout véhicule sera interdit sur une distance de 50 mètres de part et d’autre de la zone de chantier jusqu’au 28 novembre 2026 inclus.\n\nARTICLE 3 : Le présent arrêté devient exécutoire à compter de sa transmission en Préfecture du Territoire des Rives et de son affichage réglementaire.',
    originalArticle: 'ARTICLE 1ER : La circulation sur le Quai des Roseaux sera régulée par alternat par feux tricolores du 24 novembre au 28 novembre 2026.\n\nARTICLE 2 : Le stationnement de tout véhicule sera interdit sur une distance de 50 mètres de part et d’autre de la zone de chantier.\n\nARTICLE 3 : Le présent arrêté devient exécutoire à compter de son affichage.',
    isEditedInReview: true,
    editVersion: 'v1.1',
    returnFeedback: {
      initialReason: 'Préciser la date de fin d’interdiction de stationnement et joindre l’arrêté de voirie complémentaire.',
      agentResponse: 'Date modifiée au 28 novembre 2026 et plan de déviation CTM joint au dossier.',
      changedParagraph: 'ARTICLE 2 : Le stationnement de tout véhicule sera interdit sur une distance de 50 mètres de part et d’autre de la zone de chantier jusqu’au 28 novembre 2026 inclus.',
    },
  },
  {
    id: 'MP-2026-008',
    title: 'Marché Public · Réhabilitation Énergétique École des Alizés (Lot 2 CVC · 142 500 € HT)',
    circuitType: 'marche',
    circuitLabel: 'Marché Public (CAO)',
    commissionId: 'commission-1',
    applicant: 'Atelier Thermique des Rives (Attributaire Lot 2 CVC)',
    applicantAddress: 'Hôtel de Ville · 1 Rue Jean Moulin · Keravel-sur-Rive',
    createdAt: '15/11/2026 à 09:00',
    slaDeadline: '28/11/2026',
    slaStatus: 'ok',
    priority: 'normal',
    amountHt: 142500,
    delegationRuleApplied: 'Seuil > 10 000 € HT · Escalade automatique vers le Maire requise',
    currentStepIndex: 4, // 0: Agent, 1: CTM, 2: Finances, 3: DGS, 4: Maire
    status: 'pending',
    steps: [
      {
        id: 'step-agent',
        label: 'Agent instructeur',
        role: 'Responsable Marchés Publics',
        actor: 'Lise FAREL',
        status: 'completed',
        signedAt: '16/11/2026 à 11:00',
        comment: 'Offres conformes et régularité juridique vérifiée.',
        sha256: '3d9f7a2b1c8e54a0d924b1c70e2a39158c3f2d1e0a4b7c891f2e3d4c5b6a7b8c',
      },
      {
        id: 'step-ctm',
        label: 'Chef Services Techniques',
        role: 'Directeur des Bâtiments & CTM',
        actor: 'Émile Varenne',
        status: 'completed',
        signedAt: '17/11/2026 à 16:30',
        comment: 'Rapport d’analyse des offres approuvé. Note technique 18/20.',
        sha256: '6a1c8f3b2d9e74e1c258a3f01b9d47c6e5a8f2b3c4d1e0f79a8b6c5d4e3f2a1b',
      },
      {
        id: 'step-finances',
        label: 'Responsable Finances M57',
        role: 'Visa Finances M57',
        actor: 'Rémi RODEL',
        status: 'completed',
        signedAt: '18/11/2026 à 14:00',
        comment: 'Crédits votés disponibles (Compte 21312 Bâtiments scolaires, OP-2026-ECOLES).',
        sha256: '5f4e3d2c1b0a9876e43210fedcba9876543210abcdef0123456789abcdef0123',
      },
      {
        id: 'step-dgs',
        label: 'Direction Générale (DGS)',
        role: 'Contrôle Financier & Légalité',
        actor: 'Nora Delvaux (DGS)',
        status: 'completed',
        signedAt: '19/11/2026 à 10:15',
        comment: 'Imputation budgétaire conforme. Dossier certifié sans réserve pour signature du Maire.',
        sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      },
      {
        id: 'step-maire',
        label: 'Maire de Keravel-sur-Rive',
        role: 'Signature Acte d’Engagement',
        actor: 'Camille Rivel (Maire)',
        status: 'active',
      },
    ],
    documents: [
      { name: 'Acte_Engagement_Alizes_Lot2.pdf', size: '1.2 Mo', type: 'Marché public', badge: 'Dossier CAO' },
      { name: 'Rapport_Analyse_Offres_Signe.pdf', size: '4.5 Mo', type: 'Rapport technique', badge: 'Approuvé' },
    ],
    auditTrail: [
      {
        timestamp: '15/11/2026 · 09:00',
        author: 'Service Marchés Keravel-sur-Rive',
        role: 'Instructeur CAO',
        action: 'depot',
        stepName: 'Transmission PV CAO',
        comment: 'Attribution du Lot 2 à l’entreprise Atelier Thermique des Rives.',
      },
      {
        timestamp: '16/11/2026 · 11:00',
        author: 'Lise FAREL',
        role: 'Responsable Achats',
        action: 'visa',
        stepName: 'Visa Marchés Publics',
        comment: 'Dossier administratif certifié sans réserve.',
        sha256: '3d9f7a2b1c8e54a0d924b1c70e2a39158c3f2d1e0a4b7c891f2e3d4c5b6a7b8c',
      },
      {
        timestamp: '17/11/2026 · 16:30',
        author: 'Émile Varenne',
        role: 'Directeur Bâtiments & CTM',
        action: 'visa',
        stepName: 'Visa Technique Bâtiments',
        comment: 'Planning d’intervention compatible avec les vacances scolaires de Noël.',
        sha256: '6a1c8f3b2d9e74e1c258a3f01b9d47c6e5a8f2b3c4d1e0f79a8b6c5d4e3f2a1b',
      },
      {
        timestamp: '18/11/2026 · 14:00',
        author: 'Rémi RODEL',
        role: 'Responsable Finances M57',
        action: 'visa',
        stepName: 'Visa Finances M57',
        comment: 'Crédits votés disponibles sur le budget principal d’investissement 2026.',
        sha256: '5f4e3d2c1b0a9876e43210fedcba9876543210abcdef0123456789abcdef0123',
      },
      {
        timestamp: '19/11/2026 · 10:15',
        author: 'Nora Delvaux (DGS)',
        role: 'Directrice Générale',
        action: 'visa',
        stepName: 'Visa Financier DGS',
        comment: 'Crédits votés disponibles sur le budget d’investissement 2026. Transmis au Maire.',
        sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      },
    ],
    previewArticle: 'ARTICLE 1ER : Le marché de travaux pour la réhabilitation énergétique de l’école des Alizés (Lot 2 CVC) est ATTRIBUÉ à la société Atelier Thermique des Rives pour un montant de 142 500 € HT.\n\nARTICLE 2 : La dépense sera imputée sur l’opération d’investissement OP-2026-ECOLES du budget principal communal.\n\nARTICLE 3 : Le présent acte est notifié au titulaire et télétransmis au contrôle de légalité en Préfecture du Territoire des Rives.',
    originalArticle: 'ARTICLE 1ER : Le marché de travaux pour la réhabilitation énergétique de l’école des Alizés (Lot 2 CVC) est ATTRIBUÉ à la société Armor Thermique pour un montant de 148 000 € HT.\n\nARTICLE 2 : La dépense sera imputée sur l’opération d’investissement OP-2026-ECOLES.\n\nARTICLE 3 : Le présent acte est notifié au titulaire.',
    isEditedInReview: true,
    editVersion: 'v1.1',
  },
  {
    id: 'CCAS-2026-089',
    title: 'Aide Exceptionnelle d’Urgence · Précarité Énergétique Hiver 2026',
    circuitType: 'arrete',
    circuitLabel: 'Aide Sociale Légale & Facultative (CCAS)',
    commissionId: 'commission-2',
    isConfidentialCCAS: true,
    confidentialBadge: 'Accès restreint · Secret professionnel CCAS',
    applicant: 'Famille B. (Dossier Anonymisé Réf #7412)',
    applicantAddress: 'Résidence des Roseaux · Keravel-sur-Rive',
    createdAt: '19/11/2026 à 08:30',
    slaDeadline: '25/11/2026',
    slaStatus: 'warning',
    priority: 'urgent',
    currentStepIndex: 1, // 0: Travailleur Social, 1: Adjointe Affaires Sociales, 2: Maire / Présidence CCAS
    status: 'pending',
    steps: [
      {
        id: 'step-ts',
        label: 'Travailleur Social référent',
        role: 'Assistant Social CCAS',
        actor: 'Louna MIRVEL',
        status: 'completed',
        signedAt: '19/11/2026 à 10:00',
        comment: 'Évaluation sociale favorable. Reste à charge après secours d’urgence : 0 €.',
        sha256: '9a8b7c6d5e4f3210a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
      {
        id: 'step-adjointe',
        label: 'Adjointe Affaires Sociales',
        role: 'Vice-Présidente du CCAS',
        actor: 'Aline Farel (Adjointe)',
        status: 'active',
      },
      {
        id: 'step-president',
        label: 'Président du CCAS (Maire)',
        role: 'Exécutif CCAS',
        actor: 'Camille Rivel (Maire)',
        status: 'upcoming',
      },
    ],
    documents: [
      { name: 'Rapport_Evaluation_Sociale_Confidentiel.pdf', size: '480 Ko', type: 'Dossier social', badge: 'Secret Pro L.226-13' },
      { name: 'Facture_Energie_Impayee_Justificatif.pdf', size: '1.1 Mo', type: 'Justificatif de dépense', badge: 'Vérifié CCAS' },
    ],
    auditTrail: [
      {
        timestamp: '19/11/2026 · 08:30',
        author: 'Guichet CCAS Keravel-sur-Rive',
        role: 'Agent Accueil Social',
        action: 'depot',
        stepName: 'Instruction demande de secours',
        comment: 'Dossier instruit sous le sceau de la confidentialité et du secret professionnel.',
      },
      {
        timestamp: '19/11/2026 · 10:00',
        author: 'Louna MIRVEL',
        role: 'Assistante Sociale',
        action: 'visa',
        stepName: 'Évaluation médico-sociale',
        comment: 'Avis favorable pour allocation directe énergie (450 €).',
        sha256: '9a8b7c6d5e4f3210a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
    ],
    previewArticle: 'ARTICLE 1ER : Une aide financière exceptionnelle d’un montant de 450,00 € est accordée au titre du Fonds de Solidarité Énergie du CCAS de Keravel-sur-Rive.\n\nARTICLE 2 : Le versement sera opéré directement auprès du fournisseur d’énergie au bénéfice de l’usager (Dossier nominatif confidentiel #7412).\n\nARTICLE 3 : En application de l’article L.226-13 du Code Pénal et du Code de l’Action Sociale et des Familles, la présente décision est soumise au secret professionnel strict.',
  },
  {
    id: 'DELIB-2026-031',
    title: 'Délibération · Révision des Tarifs Périscolaires et Cantine M57',
    circuitType: 'deliberation',
    circuitLabel: 'Délibération Conseil Municipal',
    commissionId: 'commission-1',
    applicant: 'Direction des Finances & Moyens',
    applicantAddress: 'Hôtel de Ville · 1 Rue Jean Moulin · Keravel-sur-Rive',
    createdAt: '16/11/2026 à 14:00',
    slaDeadline: '26/11/2026',
    slaStatus: 'ok',
    priority: 'normal',
    currentStepIndex: 1, // 0: DAF, 1: DGS, 2: Maire
    status: 'pending',
    steps: [
      {
        id: 'step-daf',
        label: 'Responsable Finances M57',
        role: 'Direction Financière',
        actor: 'Rémi RODEL',
        status: 'completed',
        signedAt: '17/11/2026 à 15:30',
        comment: 'Modélisation budgétaire M57 équilibrée. Taux d’effort proportionnel validé.',
        sha256: '5f4e3d2c1b0a9876e43210fedcba9876543210abcdef0123456789abcdef0123',
      },
      {
        id: 'step-dgs',
        label: 'Direction Générale (DGS)',
        role: 'Visa de Légalité',
        actor: 'Nora Delvaux (DGS)',
        status: 'active',
      },
      {
        id: 'step-maire',
        label: 'Maire de Keravel-sur-Rive',
        role: 'Inscription à l’Ordre du Jour',
        actor: 'Camille Rivel (Maire)',
        status: 'upcoming',
      },
    ],
    documents: [
      { name: 'Projet_Deliberation_Tarifs_2026.pdf', size: '750 Ko', type: 'Projet d’acte', badge: 'Conforme M57' },
      { name: 'Grille_Quotient_Familial_Simulee.pdf', size: '1.4 Mo', type: 'Annexe financière', badge: 'Chiffrage validé' },
    ],
    auditTrail: [
      {
        timestamp: '16/11/2026 · 14:00',
        author: 'Service Finances Keravel-sur-Rive',
        role: 'Instructeur M57',
        action: 'depot',
        stepName: 'Dépôt du projet délibératif',
        comment: 'Transmission avant commission finances préparatoire.',
      },
      {
        timestamp: '17/11/2026 · 15:30',
        author: 'Rémi RODEL',
        role: 'Responsable DAF',
        action: 'visa',
        stepName: 'Validation financière préalable',
        comment: 'Recettes prévisionnelles annuelles estimées à 280 000 €.',
        sha256: '5f4e3d2c1b0a9876e43210fedcba9876543210abcdef0123456789abcdef0123',
      },
    ],
    previewArticle: 'ARTICLE 1ER : Les tarifs de la restauration scolaire et de l’accueil périscolaire pour l’année 2026-2027 sont fixés selon la grille indiciaire M57 annexée à la présente délibération.\n\nARTICLE 2 : Les tarifs sont indexés sur le quotient familial CAF avec un taux plancher de 1,10 € par repas et un plafond de 5,40 €.\n\nARTICLE 3 : La présente délibération sera transmise au Représentant de l’État au titre du contrôle de légalité (@CTES) et affichée au recueil des actes administratifs.',
  },
  {
    id: 'SUBV-2026-012',
    title: 'Convention · Subvention Municipale Club Nautique des Roseaux',
    circuitType: 'marche',
    circuitLabel: 'Convention Pluriannuelle Associative',
    commissionId: 'commission-4',
    applicant: 'Club Nautique de Keravel-sur-Rive (CNP)',
    applicantAddress: 'Cale des Roseaux · Keravel-sur-Rive',
    createdAt: '17/11/2026 à 11:30',
    slaDeadline: '25/11/2026',
    slaStatus: 'ok',
    priority: 'normal',
    currentStepIndex: 1, // 0: Service Culture/Sport, 1: Adjointe Vie Associative, 2: Maire
    status: 'pending',
    steps: [
      {
        id: 'step-service',
        label: 'Pôle Culture & Sport',
        role: 'Instructeur Associations',
        actor: 'Évan MERVEL',
        status: 'completed',
        signedAt: '18/11/2026 à 16:00',
        comment: 'Bilan d’activité et comptes certifiés conformes (SIRET 412 890 120 00018).',
        sha256: '1a2b3c4d5e6f7a8ba1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
      {
        id: 'step-adjointe',
        label: 'Adjointe Vie Associative',
        role: 'Arbitrage Subventions',
        actor: 'Éva DALRIV (Adjointe)',
        status: 'active',
      },
      {
        id: 'step-maire',
        label: 'Maire de Keravel-sur-Rive',
        role: 'Signature Convention',
        actor: 'Camille Rivel (Maire)',
        status: 'upcoming',
      },
    ],
    documents: [
      { name: 'Convention_Objectifs_CNP_2026.pdf', size: '1.3 Mo', type: 'Convention légale', badge: 'Conforme Loi 1901' },
      { name: 'Bilan_Financier_Association_2025.pdf', size: '2.4 Mo', type: 'Bilan financier', badge: 'Comptes approuvés' },
    ],
    auditTrail: [
      {
        timestamp: '17/11/2026 · 11:30',
        author: 'Guichet Associations Keravel-sur-Rive',
        role: 'Agent Pôle Vie Locale',
        action: 'depot',
        stepName: 'Dépôt dossier subvention',
        comment: 'Dossier complet conforme au règlement municipal des aides associatives.',
      },
      {
        timestamp: '18/11/2026 · 16:00',
        author: 'Évan MERVEL',
        role: 'Coordonnateur Sport',
        action: 'visa',
        stepName: 'Instruction technique & bilan',
        comment: 'Avis favorable pour subvention de fonctionnement de 6 500 € et mise à disposition de la cale.',
        sha256: '1a2b3c4d5e6f7a8ba1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
      },
    ],
    previewArticle: 'ARTICLE 1ER : Une subvention annuelle de fonctionnement de 6 500,00 € est allouée au Club Nautique de Keravel-sur-Rive pour l’exercice 2026.\n\nARTICLE 2 : En contrepartie, l’association s’engage à assurer l’initiation nautique des élèves des écoles publiques de la commune dans le cadre des activités périscolaires.\n\nARTICLE 3 : La dépense sera imputée sur les crédits ouverts à l’article 6574 du budget communal principal.',
  },
  {
    id: 'ARR-2026-012',
    title: 'Arrêté · Alignement de clôture Rue de la Fontaine',
    circuitType: 'arrete',
    circuitLabel: 'Arrêté de Voirie & Police',
    commissionId: 'commission-3',
    applicant: 'M. Nicolas ORELAN',
    applicantAddress: '8 Rue de la Fontaine · Keravel-sur-Rive',
    createdAt: '12/11/2026 à 14:00',
    slaDeadline: '15/11/2026',
    slaStatus: 'ok',
    priority: 'normal',
    currentStepIndex: 3,
    status: 'signed',
    steps: [
      { id: 'step-agent', label: 'Agent instructeur', role: 'Agent', actor: 'Maël Rivaz', status: 'completed', signedAt: '13/11/2026' },
      { id: 'step-ctm', label: 'Chef Services Techniques', role: 'CTM', actor: 'Émile Varenne', status: 'completed', signedAt: '14/11/2026' },
      { id: 'step-dgs', label: 'Direction Générale (DGS)', role: 'DGS', actor: 'Nora Delvaux', status: 'completed', signedAt: '15/11/2026' },
      { id: 'step-maire', label: 'Maire de Keravel-sur-Rive', role: 'Maire', actor: 'Camille Rivel', status: 'completed', signedAt: '15/11/2026' },
    ],
    documents: [
      { name: 'Arrete_2026_012_Scelle.pdf', size: '940 Ko', type: 'Arrêté scellé', badge: 'SHA-256 Certifié' },
    ],
    auditTrail: [
      {
        timestamp: '15/11/2026 · 17:00',
        author: 'Camille Rivel (Maire)',
        role: 'Maire',
        action: 'scellement',
        stepName: 'Signature et Scellement',
        comment: 'Arrêté signé électroniquement et télétransmis en Préfecture.',
        sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
      },
    ],
    previewArticle: 'ARTICLE 1ER : La limite d’alignement de la parcelle cadastrée AB 128 est fixée à 1,50 m de l’axe de la voie publique.\n\nARTICLE 2 : Le présent arrêté est exécutoire dès sa publication et transmission en préfecture.',
  },
];
