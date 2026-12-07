export const DEMO_COMMUNE = 'Keravel-sur-Rive';
export const DEMO_MAIL_DOMAIN = 'keravel-sur-rive.invalid';
const MANDAT_SCENARIO_DAY = '2026-11-23';

const text = (value) => typeof value === 'string' ? value.trim() : '';

export function usesMunicipalExamples(session) {
 return session?.auth_required === false && session?.demo === true;
}

export function usesMandatPublicDemo(session) {
 return usesMunicipalExamples(session) && session.public_demo === true && session.actor?.tenant_id === 'public-demo-mandat-ia';
}

export function municipalScenarioDay(session) {
 if (usesMandatPublicDemo(session)) return MANDAT_SCENARIO_DAY;
}

export function workspaceOrganizationName(session, currentName, organization) {
 if (usesMunicipalExamples(session)) return DEMO_COMMUNE;
 const tenant = text(session?.actor?.tenant_id);
 const verifiedName = tenant && organization?.tenant_id === tenant ? text(organization.name) : '';
 return text(currentName) || verifiedName || 'Votre collectivité';
}

export function workspaceDisplayName(session, demoName, members) {
 if (usesMunicipalExamples(session)) return text(demoName);
 const actor = session?.actor;
 const member = actor?.actor_id ? members.find(row=>row.id === actor.actor_id) : undefined;
 return text(session?.account?.display_name) || text(actor?.display_name) || text(member?.name);
}

export function workspaceAggregateProfileLabel(session,role,hasCommissions) {
 if (session?.auth_required !== true || role === 'admin') return 'Direction Générale';
 return hasCommissions ? 'Tous mes dossiers' : 'Dossiers attribués';
}
