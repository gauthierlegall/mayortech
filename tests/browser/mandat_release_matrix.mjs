import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const [origin, outputArgument, accessibilityFlag] = process.argv.slice(2);
if (!origin || !outputArgument) {
  throw new Error('Usage: node tests/browser/mandat_release_matrix.mjs ORIGIN OUTPUT [--axe]');
}
const output = path.resolve(outputArgument);
const baseUrl = new URL(origin);
const axeEnabled = accessibilityFlag === '--axe';
const cases = [];
const add = (name, target, expected, options = {}) => cases.push({ name, target, expected, ...options });
const demo = (name, hash, expected, options = {}) => add(name, '/demo.html#' + hash, expected, { demo: true, ...options });

add('presentation', '/', /suivi des dossiers|Mandat/i, { mobile: true });
add('fonctionnalites', '/fonctionnalites', /les fonctionnalités/i, { byText: true });
add('connexion', '/connexion.html', /connexion|bienvenue/i, { mobile: true });
add('inscription', '/inscription.html', /connexion|bienvenue|créer/i, { mobile: true });
add('recuperation', '/mot-de-passe-oublie.html', /récupérer mon accès|connexion|bienvenue|mot de passe/i);
add('mentions-legales', '/mentions-legales.html', /mentions légales/i);
add('confidentialite', '/confidentialite.html', /confidentialité|données personnelles/i);
for (const [name, profile, expected] of [
  ['accueil-dgs', 'all', /bonjour Nora/i],
  ['accueil-maire', 'elu-maire', /espace élu/i],
  ['accueil-finances', 'commission-1', /bonjour Louise/i],
  ['accueil-solidarites', 'commission-2', /bonjour Oscar/i],
  ['accueil-travaux', 'commission-3', /accueil travaux/i],
  ['accueil-culture', 'commission-4', /bonjour Célia/i],
]) {
  demo(name, '/', expected, { profile, mobile: ['all', 'elu-maire', 'commission-3'].includes(profile) });
}
demo('dossiers-dgs', '/dossiers?view=projects', /opérations communales|dossiers/i, { mobile: true });
demo('chantiers-travaux', '/chantiers', /chantiers|dossiers/i, { profile: 'commission-3' });
demo('cartographie', '/dossiers?view=map', /carte du territoire/i, { profile: 'commission-3', byText: true });
demo('scolaire', '/dossiers?view=campaigns', /campagnes scolaires/i, { profile: 'commission-2', byText: true });
demo('finances', '/dossiers?view=arbitration', /arbitrage budgétaire/i, { profile: 'commission-1', byText: true });
demo('dossiers-culture', '/dossiers?view=projects', /fête des associations/i, { profile: 'commission-4', byText: true });
demo('fiche-situation', '/chantiers/TRV-2026-014', /parvis de l.école des Alizés/i, { mobile: true, profile: 'commission-3' });
for (const [view, expected] of [
  ['table', 'Voir sur le planning'], ['kanban', 'Valider le cheminement piéton'],
  ['planning', 'Valider le cheminement piéton'], ['terrain', 'constat'],
  ['documents', 'Lire la source'], ['exchanges', 'Échanges'],
]) {
  demo('fiche-' + view, '/chantiers/TRV-2026-014?view=' + view, new RegExp(expected, 'i'), {
    profile: 'commission-3', byText: true, mobile: ['planning', 'documents'].includes(view),
  });
}
demo('fiche-culture', '/chantiers/CUL-2026-009?view=culture', /culture, sport.*événementiel/i, { profile: 'commission-4' });
demo('actions', '/actions', /actions/i, { profile: 'commission-3', byText: true });
demo('planning-gantt', '/planning?view=gantt', /planning travaux/i, { profile: 'commission-3', mobile: true });
demo('planning-liste', '/planning?view=list', /planning travaux/i, { profile: 'commission-3', selector: '[aria-label="Actions planifiées"]' });
demo('suivi-terrain', '/terrain', /suivi terrain/i, { profile: 'commission-3', mobile: true });
demo('informations-a-verifier', '/review', /informations? à vérifier/i, { profile: 'commission-3' });
demo('agenda', '/agenda', /agenda/i, { profile: 'commission-3', mobile: true });
demo('agenda-periode-explicite', '/agenda?date=2026-11-27', /novembre 2026/i, { profile: 'commission-3', byText: true });
demo('organigramme', '/organigramme', /organigramme/i, { mobile: true });
demo('conseil-ordre-du-jour', '/seances', /séance ordinaire/i, { profile: 'elu-maire', mobile: true });
demo('conseil-quorum', '/seances', /séance ordinaire/i, { profile: 'elu-maire', click: /tenue de séance/i });
demo('conseil-proces-verbal', '/seances', /séance ordinaire/i, { profile: 'elu-maire', click: /procès-verbal/i });
demo('outlook-messagerie', '/connexions', /messagerie Outlook/i, { mobile: true });
demo('outlook-agenda', '/connexions', /messagerie Outlook/i, { click: /^Agendas$/i, after: /calendrier Outlook/i });
demo('assistant', '/assistant', /assistant/i, { mobile: true, click: /voir un exemple/i });
demo('notifications-telegram', '/assistant?settings=notifications', /telegram/i, { byText: true });
demo('circuits-validation', '/workflows?dossier=ARR-2026-019', /arrêté|à valider/i, { byText: true, mobile: true });
demo('circuits-suivi-arrete', '/workflows/suivi?dossier=ARR-2026-019', /arrêté/i, { byText: true, mobile: true });
demo('circuits-suivi-marche', '/workflows/suivi?dossier=MP-2026-008', /marché public/i, { byText: true });
demo('circuits-concepteur', '/concepteur', /concepteur/i, { mobile: true });
demo('circuits-brouillon', '/concepteur?draft=1', /brouillon de circuit|nouveau circuit/i, { mobile: true });
for (const section of ['appearance', 'enrolement', 'modules', 'connexions', 'arbitrages', 'securite', 'members', 'roles', 'audit']) {
  demo('parametres-' + section, '/parametres?section=' + section, /paramètres de l.espace/i, {
    forbiddenAction: section === 'modules' ? /^(Activer|Désactiver)( |$)/ : undefined,
  });
}
demo('configuration-initiale', '/connexion', /connexions/i);
demo('messagerie-ancienne-entree', '/messagerie', /outlook|messagerie/i, { byText: true });
for (const route of ['/quick-sign', '/suivi-public', '/registre-public']) {
  demo(route.slice(1) + '-garde', route, /simulation locale/i);
}

function requestPath(url) {
  return new URL(url).pathname;
}

async function runCase(browser, entry, mobile) {
  const width = mobile ? 390 : 1920;
  const height = mobile ? 844 : 1080;
  const context = await browser.newContext({
    locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width, height },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const pageErrors = [];
  const apiErrors = new Map();
  const blockedWrites = [];
  const status = { name: entry.name, target: entry.target, profile: entry.profile ?? 'all', width, height };
  await context.route('**/api/**', route => {
    const request = route.request();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
    blockedWrites.push(request.method() + ' ' + requestPath(request.url()));
    return route.abort();
  });
  page.on('pageerror', failure => pageErrors.push(failure.message));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === baseUrl.origin && url.pathname.startsWith('/api/') && response.status() >= 400) {
      apiErrors.set(url.pathname, response.status());
    }
  });

  try {
    if (entry.demo && entry.profile && entry.profile !== 'all') {
      await page.goto(new URL('/demo.html#/', baseUrl).href, { waitUntil: 'domcontentloaded' });
      await page.getByRole('combobox', { name: 'Personne', exact: true }).selectOption(entry.profile);
      await page.locator('.demo-person-select select:enabled')
        .filter({ has: page.locator(`option[value="${entry.profile}"]:checked`) }).waitFor();
    }
    const response = await page.goto(new URL(entry.target, baseUrl).href, { waitUntil: 'domcontentloaded' });
    if (response && !response.ok()) throw new Error('HTTP ' + response.status());
    const visible = entry.byText ? page.getByText(entry.expected) : page.getByRole('heading', { name: entry.expected });
    await visible.filter({ visible: true }).first().waitFor({ timeout: 8500 });
    if (entry.selector) await page.locator(entry.selector).waitFor({ timeout: 6000 });
    if (entry.click) {
      await page.getByRole('button', { name: entry.click }).first().click({ timeout: 5000 });
      if (entry.after) await page.getByRole('heading', { name: entry.after }).first().waitFor({ timeout: 5000 });
    }
    // Let navigation and lazy panels finish before measuring or capturing the page.
    await page.waitForLoadState('networkidle', { timeout: 4500 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    if (entry.forbiddenAction && await page.getByRole('button', { name: entry.forbiddenAction }).count()) {
      throw new Error('Une commande de modification apparaît dans la démo en consultation.');
    }
    if (entry.demo && entry.profile) {
      const current = page.getByRole('combobox', { name: 'Personne', exact: true });
      if (await current.isVisible() && await current.inputValue() !== entry.profile) throw new Error('Profil actif inattendu');
    }
    status.ok = true;
    if (axeEnabled) {
      const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      status.accessibility = report.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.length }));
    }
  } catch (failure) {
    status.ok = false;
    status.error = String(failure.message).split('\n').slice(0, 4).join('\n');
  }
  try {
    status.location = page.url();
    status.layout = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth,
      headings: [...document.querySelectorAll('h1')].filter(el => el.checkVisibility()).map(el => el.textContent.trim()),
    }));
    status.capture = entry.name + '-' + width + '.png';
    await page.screenshot({ path: path.join(output, 'screens', status.capture), animations: 'disabled', timeout: 6000 });
  } catch (failure) {
    status.ok = false;
    status.error ??= failure.message;
    delete status.capture;
  } finally {
    await context.close();
  }
  status.pageErrors = pageErrors;
  status.apiErrors = Object.fromEntries(apiErrors);
  status.blockedWrites = blockedWrites;
  status.ok &&= pageErrors.length === 0;
  return status;
}

await mkdir(path.join(output, 'screens'), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  const queue = cases.flatMap(entry => entry.mobile ? [[entry, false], [entry, true]] : [[entry, false]]);
  for (let offset = 0; offset < queue.length; offset += 3) {
    const batch = await Promise.all(queue.slice(offset, offset + 3).map(([entry, mobile]) => runCase(browser, entry, mobile)));
    results.push(...batch);
    for (const result of batch) console.log(result.ok ? 'OK' : 'À revoir', result.name, result.width);
  }
} finally {
  await browser.close();
  await writeFile(path.join(output, 'resultats.json'), JSON.stringify(results, null, 2));
}
console.log(results.filter(result => result.ok).length + '/' + results.length + ' vues conformes aux attentes de navigation');
if (results.some(result => !result.ok)) process.exitCode = 1;
