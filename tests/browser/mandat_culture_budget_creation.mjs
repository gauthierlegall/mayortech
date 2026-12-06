import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || new URL(origin).hostname !== '127.0.0.1' || !output) {
  throw new Error('Usage: node tests/browser/mandat_culture_budget_creation.mjs LOOPBACK_ORIGIN OUTPUT');
}
await mkdir(output, {recursive: true});
const browser = await chromium.launch({channel: 'chrome'});
const context = await browser.newContext({locale: 'fr-FR', viewport: {width: 1920, height: 1080}});
const submittedBudgets = [];
let savedBudget = null;
let unavailableRead = '/reservations';
let releaseSave;
const pendingSave = new Promise(resolve => { releaseSave = resolve; });

try {
  await context.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && unavailableRead && path.endsWith(unavailableRead)) {
      return route.fulfill({status: 503, json: {detail: 'Indisponibilité de recette'}});
    }
    if (path.endsWith('/budget')) {
      if (request.method() === 'GET') return route.fulfill({json: {sheet: savedBudget}});
      if (request.method() === 'POST') {
        const payload = request.postDataJSON();
        submittedBudgets.push(payload);
        await pendingSave;
        savedBudget = {id: 'recette-budget', version: 1, ...payload};
        return route.fulfill({json: {sheet: savedBudget}});
      }
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.abort();

    // Exercise the private UI in this browser by simulating an editor on the local read-only fixture.
    if (/\/(session|bootstrap)$/.test(path) || /\/projects\/[^/]+$/.test(path)) {
      const response = await route.fetch();
      const json = await response.json();
      if (path.endsWith('/session')) json.public_demo = false;
      if (path.endsWith('/bootstrap')) json.permissions.workspace.write = true;
      if (json.reference === 'CUL-2026-009') json.can_edit = true;
      return route.fulfill({response, json});
    }
    return route.continue();
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', failure => pageErrors.push(failure.message));
  await page.goto(new URL('/demo.html#/chantiers/CUL-2026-009?view=culture', origin).href);
  const createBudget = page.getByRole('button', {name: 'Créer un budget', exact: true});
  const reserve = page.getByRole('button', {name: 'Réserver le créneau', exact: true});
  await createBudget.waitFor();
  assert.equal(await reserve.count(), 0, 'Le registre indisponible doit empêcher toute réservation.');
  assert.equal(await page.getByText(/Aucun créneau enregistré/).count(), 0);
  await page.getByRole('alert').filter({hasText: /Les créneaux réservés n’ont pas pu être chargés/}).waitFor();
  await page.screenshot({path: join(output, 'registre-salles-indisponible.png')});
  unavailableRead = '/culture/rooms';
  await page.getByRole('button', {name: 'Actualiser', exact: true}).click();
  await page.getByRole('alert').filter({hasText: /La liste des salles n’a pas pu être chargée/}).waitFor();
  await page.getByText('Espace Maison des Aulnes (Grande Salle)', {exact: true}).waitFor();
  assert.equal(await reserve.count(), 0, 'Le catalogue indisponible doit empêcher toute réservation.');
  unavailableRead = null;
  await page.getByRole('button', {name: 'Actualiser', exact: true}).click();
  await reserve.waitFor();
  await createBudget.click();

  const dialog = page.getByRole('dialog', {name: 'Créer un budget', exact: true});
  await dialog.waitFor({state: 'visible', timeout: 5000});
  assert.equal(submittedBudgets.length, 0);
  assert.equal(await dialog.getByLabel('Dépenses prévues (€)').inputValue(), '');
  assert.equal(await dialog.getByLabel('Subventions prévues (€)').inputValue(), '');
  assert.equal(await dialog.getByLabel('Base fiscale').inputValue(), '');
  await page.screenshot({path: join(output, 'budget-creation-vide.png')});
  await dialog.getByRole('button', {name: 'Annuler', exact: true}).click();
  assert.equal(submittedBudgets.length, 0);
  await page.getByRole('button', {name: 'Créer un budget', exact: true}).click();

  await dialog.getByLabel('Titre').fill('Budget de recette');
  await dialog.getByLabel('Exercice').fill('2028');
  const firstVariant = dialog.getByRole('group', {name: 'Première variante'});
  await firstVariant.getByLabel('Nom de la variante').fill('Scénario associatif');
  await firstVariant.getByLabel('Base fiscale').selectOption('ht');
  await firstVariant.getByLabel('Dépenses prévues (€)').fill('1125.50');
  await firstVariant.getByLabel('Subventions prévues (€)').fill('200.30');
  const alternative = dialog.getByRole('group', {name: 'Deuxième variante'});
  assert.equal(await alternative.count(), 0);
  await dialog.getByRole('button', {name: 'Ajouter une deuxième variante'}).click();
  await alternative.getByLabel('Nom de la variante').fill('Avec animation');
  await alternative.getByLabel('Base fiscale').selectOption('ttc');
  await alternative.getByLabel('Dépenses prévues (€)').fill('1850.35');
  await alternative.getByLabel('Subventions prévues (€)').fill('0');
  const save = dialog.getByRole('button', {name: 'Enregistrer le brouillon', exact: true});
  await save.click();
  await dialog.getByRole('button', {name: 'Enregistrement…', exact: true}).waitFor();
  assert.ok(await dialog.getByRole('button', {name: 'Enregistrement…', exact: true}).isDisabled());
  releaseSave();
  await dialog.waitFor({state: 'hidden'});
  await page.getByText(/^925,20\s€$/).waitFor();
  assert.deepEqual(submittedBudgets, [{
    title: 'Budget de recette', exercise: 2028, status: 'draft',
    variants: [
      {id: 'var-1', label: 'Scénario associatif', tax_basis: 'ht', amount_cents: 112550, subsidies_cents: 20030},
      {id: 'var-2', label: 'Avec animation', tax_basis: 'ttc', amount_cents: 185035, subsidies_cents: 0},
    ],
  }]);
  await page.getByRole('button', {name: 'Avec animation', exact: true}).click();
  await page.getByText(/^1\s850,35\s€$/).first().waitFor();
  assert.deepEqual(pageErrors, []);
  await page.screenshot({path: join(output, 'budget-creation-enregistre.png')});
} finally {
  releaseSave();
  await browser.close();
}

console.log('Création de budget vérifiée avec réponses locales contrôlées et une seule requête d’enregistrement.');
