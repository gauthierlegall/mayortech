const shared = ['notes', 'actions', 'documents', 'mail'];
const crossServiceProfiles = new Set(['all', 'elu-maire']);

export function projectViewIds(project, profile, hasModule) {
  const commission = project.commission_id;
  const specialty = project.specialization;
  if (commission && !crossServiceProfiles.has(profile) && profile !== commission) {
    return shared;
  }
  let operational = [];
  const works = commission === 'commission-3' ? !specialty || specialty === 'travaux' : !commission && specialty === 'travaux';
  if (works && hasModule('travaux_terrain')) operational = ['planning', 'terrain'];
  if (profile === 'elu-maire' && !operational.length) return shared;
  if (commission === 'commission-3') {
    if (specialty === 'urbanisme' && hasModule('urbanisme_ads')) operational = ['urbanisme'];
    if (specialty === 'ports' && hasModule('ports_littoral')) operational = ['urbanisme'];
  }
  if (commission === 'commission-2' && hasModule('enfance_ccas')) operational = ['social'];
  if (commission === 'commission-4' && hasModule('culture_associations')) operational = ['culture'];
  return [...shared.slice(0, 2), ...operational, ...shared.slice(2)];
}
