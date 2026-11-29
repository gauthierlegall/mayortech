export function workflowPresentation(session, access) {
  if (session?.auth_required !== false || session?.demo !== true) return 'unavailable';
  return session.public_demo === false && access?.signature_simulation === true
    ? 'simulation'
    : 'consultation';
}

export function canDraftPublicWorkflow(session, profile) {
  return profile === 'all'
    && session?.authenticated === true
    && session.auth_required === false
    && session.demo === true
    && session.public_demo === true
    && session.actor?.tenant_id === 'public-demo-mandat-ia';
}
