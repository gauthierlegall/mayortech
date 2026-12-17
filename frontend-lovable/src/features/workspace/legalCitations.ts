export interface LegalCitation {
  id: string;
  code: string;
  article: string;
  shortLabel: string;
  status: 'En vigueur';
  excerpt: string;
  scopeNote: string;
}

export const LEGAL_CITATIONS: Record<string, LegalCitation> = {
  'cgct-l2121-11': {
    id: 'cgct-l2121-11',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-11',
    shortLabel: 'CGCT L. 2121-11',
    status: 'En vigueur',
    excerpt:
      'Dans les communes de moins de 3 500 habitants, la convocation est adressée trois jours francs au moins avant celui de la réunion. En cas d’urgence, le délai peut être abrégé par le maire, sans pouvoir être toutefois inférieur à un jour franc.',
    scopeNote: 'Convocation des communes < 3 500 habitants (jours francs hors envoi et séance).',
  },
  'cgct-l2121-12': {
    id: 'cgct-l2121-12',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-12',
    shortLabel: 'CGCT L. 2121-12',
    status: 'En vigueur',
    excerpt:
      'Dans les communes de 3 500 habitants et plus, une note explicative de synthèse sur les affaires soumises à délibération doit être adressée avec la convocation aux membres du conseil municipal. Le délai de convocation est fixé à cinq jours francs.',
    scopeNote: 'Note de synthèse obligatoire et délai de 5 jours francs (≥ 3 500 habitants).',
  },
  'cgct-l2121-15': {
    id: 'cgct-l2121-15',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-15',
    shortLabel: 'CGCT L. 2121-15',
    status: 'En vigueur',
    excerpt:
      'Le procès-verbal de chaque séance, rédigé par le ou les secrétaires, est arrêté au commencement de la séance suivante et signé par le maire et le ou les secrétaires. Dans la semaine qui suit la séance au cours de laquelle il a été arrêté, il est publié sous forme électronique.',
    scopeNote: 'Réforme Ordonnance n° 2021-1310 : arrêt du PV et publication sous 1 semaine.',
  },
  'cgct-l2121-17': {
    id: 'cgct-l2121-17',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-17',
    shortLabel: 'CGCT L. 2121-17',
    status: 'En vigueur',
    excerpt:
      'Le conseil municipal ne délibère valablement que lorsque la majorité de ses membres en exercice est présente. Un conseiller empêché d’assister à une séance peut donner à un collègue de son choix pouvoir écrit de voter en son nom.',
    scopeNote: 'Quorum apprécié sur les présents en exercice (hors pouvoirs, art. L. 2121-20 max 1 pouvoir).',
  },
  'cgct-l2121-25': {
    id: 'cgct-l2121-25',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-25',
    shortLabel: 'CGCT L. 2121-25',
    status: 'En vigueur',
    excerpt:
      'Dans un délai d’une semaine à compter de la séance, la liste des délibérations examinées par le conseil municipal est affichée à la mairie et mise en ligne sur le site internet de la commune, lorsqu’il existe.',
    scopeNote: 'Affichage mairie + publication en ligne sous 7 jours.',
  },
  'cgct-l2121-29': {
    id: 'cgct-l2121-29',
    code: 'Code général des collectivités territoriales',
    article: 'Article L. 2121-29',
    shortLabel: 'CGCT L. 2121-29',
    status: 'En vigueur',
    excerpt:
      'Le conseil municipal règle par ses délibérations les affaires de la commune. Il donne son avis toutes les fois que cet avis est requis par les lois et règlements, ou qu’il est demandé par le représentant de l’État dans le département.',
    scopeNote: 'Clause générale de compétence et fondement des délibérations municipales.',
  },
  'loi-2000-321-art10': {
    id: 'loi-2000-321-art10',
    code: 'Loi n° 2000-321 du 12 avril 2000 (DCRA)',
    article: 'Article 10',
    shortLabel: 'Loi 2000-321 art. 10',
    status: 'En vigueur',
    excerpt:
      'L’autorité administrative qui attribue une subvention doit, lorsque cette subvention dépasse un seuil défini par décret (23 000 €), conclure une convention avec l’organisme de droit privé qui en bénéficie, définissant l’objet, le montant, les modalités de versement et les conditions d’utilisation.',
    scopeNote: 'Convention obligatoire au-delà de 23 000 € de subvention annuelle à une association.',
  },
  'urbanisme-r423-22': {
    id: 'urbanisme-r423-22',
    code: 'Code de l’urbanisme',
    article: 'Article R. 423-22',
    shortLabel: 'Code urb. R. 423-22',
    status: 'En vigueur',
    excerpt:
      'Le dossier est réputé complet si l’autorité compétente n’a pas, dans le délai d’un mois à compter du dépôt du dossier en mairie, notifié au demandeur la liste des pièces manquantes dans les conditions prévues par les articles R. 423-38 et R. 423-41.',
    scopeNote: 'Complétude ADS impérative sous 1 mois (suspension 3 mois sur relance).',
  },
  'ccp-l2123-1': {
    id: 'ccp-l2123-1',
    code: 'Code de la commande publique',
    article: 'Article L. 2123-1',
    shortLabel: 'CCP L. 2123-1',
    status: 'En vigueur',
    excerpt:
      'Une procédure adaptée (MAPA) est une procédure par laquelle l’acheteur définit librement les modalités de passation du marché, dans le respect des principes de la commande publique et des seuils européens applicables.',
    scopeNote: 'Marchés publics : justification des critères, seuils CAO et traçabilité d’attribution.',
  },
  'cp-l226-13': {
    id: 'cp-l226-13',
    code: 'Code pénal & CASF L. 133-5',
    article: 'Article 226-13',
    shortLabel: 'Code pénal 226-13',
    status: 'En vigueur',
    excerpt:
      'La révélation d’une information à caractère secret par une personne qui en est dépositaire soit par état ou par profession, soit en raison d’une fonction ou d’une mission temporaire, est punie d’un an d’emprisonnement et de 15 000 euros d’amende.',
    scopeNote: 'Secret professionnel CCAS / action sociale : non-publication stricte des actes nominatifs.',
  },
};

export function citationForCircuit(circuitType?: string, isCcas?: boolean): LegalCitation[] {
  if (isCcas) return [LEGAL_CITATIONS['cp-l226-13'], LEGAL_CITATIONS['cgct-l2121-29']];
  switch (circuitType) {
    case 'permis':
      return [LEGAL_CITATIONS['urbanisme-r423-22'], LEGAL_CITATIONS['cgct-l2121-29']];
    case 'marche':
      return [LEGAL_CITATIONS['ccp-l2123-1'], LEGAL_CITATIONS['cgct-l2121-29']];
    case 'deliberation':
      return [LEGAL_CITATIONS['cgct-l2121-29'], LEGAL_CITATIONS['cgct-l2121-15']];
    default:
      return [LEGAL_CITATIONS['cgct-l2121-29'], LEGAL_CITATIONS['cgct-l2121-25']];
  }
}
