export const workflowSections = [
  {id:'validation', path:'/workflows', label:'À valider'},
  {id:'suivi', path:'/workflows/suivi', label:'Suivi'},
  {id:'concepteur', path:'/concepteur', label:'Concepteur'},
];

export function workflowNavigationHref(path, search = '') {
  const dossier = new URLSearchParams(search).get('dossier');
  if (!dossier || path === '/concepteur') return '#' + path;
  return '#' + path + '?' + new URLSearchParams({dossier});
}

export function workflowSection(pathname, search = '') {
  const path = pathname.replace(/\/$/, '');
  if (path === '/concepteur') return 'concepteur';
  if (path === '/workflows/suivi' || path === '/suivi') return 'suivi';
  if (path !== '/workflows' && path !== '/processus') return null;
  const requested = new URLSearchParams(search).get('tab');
  return requested === 'suivi' || requested === 'concepteur' ? requested : 'validation';
}
