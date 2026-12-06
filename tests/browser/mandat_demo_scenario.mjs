import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_demo_scenario.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive: true});

const browser = await chromium.launch({channel: 'chrome'});
const context = await browser.newContext({
  locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: {width: 1920, height: 1080},
});
const page = await context.newPage();
const result = {checks: [], blockedWrites: [], pageErrors: []};
const navigate = hash => page.goto(new URL('/demo.html#' + hash, origin).href);
const expectVisible = async (target, check) => {
  await target.first().waitFor({state: 'visible', timeout: 8000});
  result.checks.push(check);
};
await context.route('**/api/**', route => {
  const request = route.request();
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
  result.blockedWrites.push(request.method() + ' ' + new URL(request.url()).pathname);
  return route.abort();
});
page.on('pageerror', failure => result.pageErrors.push(failure.message));

try {
  await page.clock.setFixedTime(new Date('2027-01-15T11:00:00+01:00'));
  await navigate('/');
  await page.getByRole('combobox', {name: 'Personne', exact: true}).selectOption('commission-3');
  await expectVisible(page.getByRole('heading', {name: 'Accueil Travaux'}), 'Accueil Travaux');
  await page.screenshot({path: join(output, 'accueil-travaux.png')});
  await expectVisible(page.getByText('Scénario du lundi 23 novembre 2026', {exact: false}), 'Date du scénario explicite');
  await expectVisible(page.getByRole('region', {name: 'Prochaines échéances'}).getByText('Valider le cheminement piéton'), 'Échéance à venir');
  await expectVisible(page.getByRole('link', {name: 'Visite du parvis avec le service scolaire'}), 'Rendez-vous à venir');

  await navigate('/planning?view=gantt');
  await expectVisible(page.getByRole('region', {name: 'Planning de novembre 2026'}), 'Gantt ouvert sur novembre');
  await expectVisible(page.getByRole('button', {name: 'Début du scénario'}), 'Retour au scénario dans le Gantt');
  await page.getByRole('button', {name: 'Mois suivant'}).click();
  await expectVisible(page.getByRole('heading', {name: 'décembre 2026'}), 'Navigation Gantt');
  await page.getByRole('button', {name: 'Début du scénario'}).click();
  await expectVisible(page.getByRole('region', {name: 'Planning de novembre 2026'}), 'Retour Gantt sur novembre');
  await page.screenshot({path: join(output, 'planning-travaux.png')});

  await navigate('/agenda?date=2026-12-03');
  await expectVisible(page.getByRole('heading', {name: 'décembre 2026'}), 'Lien avec période explicite respecté');
  await page.getByRole('button', {name: 'Début du scénario'}).click();
  await expectVisible(page.getByRole('heading', {name: 'novembre 2026'}), 'Retour agenda sur novembre');
  await expectVisible(page.getByText('Visite du parvis avec le service scolaire', {exact: true}), 'Rendez-vous du scénario dans l’agenda');
  await page.screenshot({path: join(output, 'agenda-travaux.png')});

  assert.deepEqual(result.blockedWrites, []);
  assert.deepEqual(result.pageErrors, []);
  result.ok = true;
} catch (error) {
  result.ok = false;
  result.error = error.message;
  throw error;
} finally {
  await writeFile(join(output, 'resultats.json'), JSON.stringify(result, null, 2));
  await browser.close();
}

console.log('Le scénario Travaux reste cohérent avec une horloge en janvier 2027.');
