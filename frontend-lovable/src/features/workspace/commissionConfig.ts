
export interface CommissionConfig {
  fullName: string;
  shortName: string;
  greetingName: string;
  poleSublabel: string;
  allowedDossierIds: string[];
  hasChantiers: boolean;
}

const profiles: Record<string, CommissionConfig> = {
  all: {
    fullName: 'Nora Delvaux', shortName: 'Direction Générale', greetingName: 'Nora',
    poleSublabel: 'Direction Générale', allowedDossierIds: ['PC-2026-042', 'ARR-2026-019', 'MP-2026-008'], hasChantiers: false,
  },
  'elu-maire': {
    fullName: 'Camille Rivel', shortName: 'Camille Rivel · Maire', greetingName: 'Camille',
    poleSublabel: 'Maire de Keravel-sur-Rive', allowedDossierIds: ['PC-2026-042', 'ARR-2026-019', 'MP-2026-008', 'DELIB-2026-031'], hasChantiers: false,
  },
  'commission-1': {
    fullName: 'Louise Mireval', shortName: 'Finances & Supports', greetingName: 'Louise',
    poleSublabel: 'Finances', allowedDossierIds: ['MP-2026-008', 'DELIB-2026-031'], hasChantiers: false,
  },
  'commission-2': {
    fullName: 'Oscar Lorvec', shortName: 'Action sociale & CCAS', greetingName: 'Oscar',
    poleSublabel: 'CCAS', allowedDossierIds: ['CCAS-2026-089'], hasChantiers: false,
  },
  'commission-3': {
    fullName: 'Mila Nérac', shortName: 'Urbanisme & Travaux', greetingName: 'Mila',
    poleSublabel: 'Urbanisme', allowedDossierIds: ['PC-2026-042', 'ARR-2026-019'], hasChantiers: true,
  },
  'commission-4': {
    fullName: 'Célia Valnor', shortName: 'Culture & Sport', greetingName: 'Célia',
    poleSublabel: 'Culture & Sport', allowedDossierIds: ['SUBV-2026-012'], hasChantiers: false,
  },
};

export function getCommissionConfig(commissionId?: string | null): CommissionConfig {
  return profiles[commissionId || 'all'] || profiles.all;
}

