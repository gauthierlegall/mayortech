import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_culture_navigation.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive: true});

const browser = await chromium.launch({channel: 'chrome'});
const results = [];

try {
  for (const [size, viewport] of [
    ['full-hd', {width: 1920, height: 1080}],
    ['mobile', {width: 390, height: 844}],
  ]) {
    const context = await browser.newContext({locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport});
    const result = {size, checks: [], blockedWrites: [], pageErrors: []};
    results.push(result);
    await context.route('**/api/**', route => {
      const request = route.request();
      if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
      result.blockedWrites.push(request.method() + ' ' + new URL(request.url()).pathname);
      return route.abort();
    });

    try {
      const page = await context.newPage();
      page.on('pageerror', failure => result.pageErrors.push(failure.message));
      const see = (role, name) => page.getByRole(role, {name, exact: true}).waitFor({state: 'visible', timeout: 8000});
      const show = path => page.goto(new URL('/demo.html#' + path, origin).href);
      const profile = page.getByRole('combobox', {name: 'Personne', exact: true});
      const shot = name => page.screenshot({path: join(output, name + '-' + size + '.png')});

      await show('/');
      await profile.selectOption('commission-4');
      await see('heading', 'Bonjour Célia');
      await page.getByRole('link', {name: /Fête des associations/}).first().click();
      await see('heading', 'Fête des associations');
      await see('heading', 'Situation actuelle');
      await shot('situation-culture');
      result.tabs = await page.getByRole('tab').allTextContents();

      const tab = page.getByRole('tab', {name: 'Réservations et budget', exact: true});
      assert.equal(await tab.count(), 1, 'Les réservations et le budget doivent être nommés sur l’onglet.');
      assert.ok(await tab.evaluate(element => {
        const label = document.createRange();
        label.selectNodeContents(element);
        const text = label.getBoundingClientRect();
        const button = element.getBoundingClientRect();
        return text.left >= button.left && text.right <= button.right;
      }), 'Le libellé complet doit tenir dans son onglet.');
      const entry = page.getByRole('button', {name: 'Voir les réservations et le budget', exact: true});
      assert.ok(await entry.isVisible(), 'La situation doit donner accès aux réservations et au budget.');
      await entry.focus();
      await entry.press('Enter');
      await see('heading', 'Créneaux des salles municipales');
      await see('heading', 'Fiche Budgétaire Prévisionnelle');
      await page.getByText('Espace Maison des Aulnes (Grande Salle)', {exact: true}).waitFor({state: 'visible'});
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      assert.ok(await tab.evaluate(element => element === document.activeElement));
      assert.match(new URL(page.url()).hash, /[?&]view=culture/);
      assert.equal(await page.getByRole('button', {name: 'Réserver le créneau'}).count(), 0);
      result.checks.push('Onglet explicite, accès au clavier depuis Situation et consultation en lecture seule');
      await shot('reservations-budget');

      const variant = page.getByRole('button', {name: 'Stands et scène', exact: true});
      await variant.click();
      assert.equal(await variant.getAttribute('aria-pressed'), 'true');
      await page.getByText(/^3\s650,00\s€$/).waitFor({state: 'visible'});
      const remaining = page.getByText(/^2\s850,00\s€$/);
      await remaining.waitFor({state: 'visible'});
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('link', {name: 'Export CSV', exact: true}).click(),
      ]);
      const csv = await readFile(await download.path(), 'utf8');
      assert.match(csv, /;Stands associatifs;TTC;2400\.00;800\.00;1600\.00;/);
      assert.match(csv, /;Stands et scène;TTC;3650\.00;800\.00;2850\.00;/);
      assert.equal(await page.getByRole('columnheader', {name: 'Poste budgétaire'}).count(), 0);
      result.checks.push('Les totaux de la variante sont identiques à l’export, sans ventilation inventée');
      await remaining.scrollIntoViewIfNeeded();
      await shot('variante-budget');

      await page.reload();
      await see('heading', 'Créneaux des salles municipales');
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      result.checks.push('Lien direct conservé au rechargement');

      await show('/');
      await profile.selectOption('commission-3');
      await see('heading', 'Accueil Travaux');
      await show('/chantiers/TRV-2026-014');
      await see('heading', 'Situation actuelle');
      assert.equal(await tab.count(), 0);
      assert.equal(await entry.count(), 0);
      result.checks.push('Aucun accès Culture sur un chantier Travaux');

      assert.deepEqual(result.blockedWrites, []);
      assert.deepEqual(result.pageErrors, []);
      result.ok = true;
    } catch (error) {
      result.ok = false;
      result.error = error.message;
    } finally {
      await context.close();
    }
  }
} finally {
  await writeFile(join(output, 'resultats.json'), JSON.stringify(results, null, 2));
  await browser.close();
}

const failures = results.filter(result => !result.ok);
assert.deepEqual(failures.map(({size, error}) => ({size, error})), []);
console.log('Navigation Culture validée en Full HD et sur mobile.');
