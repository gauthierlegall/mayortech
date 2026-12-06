import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output, scope = 'global'] = process.argv.slice(2);
if (!origin || !output || new URL(origin).hostname !== '127.0.0.1' || !['global', 'chantier'].includes(scope)) {
  throw new Error('Usage: node tests/browser/mandat_planning_recovery.mjs LOCAL_ORIGIN CAPTURES [global|chantier]');
}
await mkdir(output, {recursive: true});

const results = [];
async function checkRecovery(browser, width, height) {
  const context = await browser.newContext({viewport: {width, height}, isMobile: width < 600, hasTouch: width < 600,
    locale: 'fr-FR', serviceWorkers: 'block'});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const result = {scope, width, height, blockedWrites: [], pageErrors: [], captures: []};
  results.push(result);
  const capture = async name => {
    const file = `${name}-${width}.png`;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path: join(output, file), animations: 'disabled', timeout: 10000});
    result.captures.push(file);
  };
  let stallPages = false;
  let requestsWaiting = 0;
  let release;
  const released = new Promise(resolve => { release = resolve; });
  try {
    page.on('pageerror', failure => result.pageErrors.push(failure.message));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        result.blockedWrites.push(`${request.method()} ${url.pathname}`);
        return route.abort();
      }
      if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) return route.abort();
      if (stallPages && url.pathname === '/api/v1/pages') {
        requestsWaiting++;
        await released;
      }
      return route.continue().catch(() => {});
    });

    await page.goto(`${origin}/demo.html#/`, {waitUntil: 'domcontentloaded'});
    const person = page.getByRole('combobox', {name: 'Personne', exact: true});
    await person.selectOption('commission-3');
    await expect(person).toHaveValue('commission-3');
    await expect(person).toBeEnabled();
    await expect(page.getByRole('heading', {name: 'Accueil Travaux', exact: true})).toBeVisible();
    if (scope === 'global') {
      await page.getByRole('link', {name: 'Ouvrir le Gantt', exact: true}).click();
    } else {
      const project = page.locator('a[href^="#/chantiers/"]').filter({hasText: "Parvis de l'école des Alizés"}).first();
      const path = (await project.getAttribute('href')).split('?')[0];
      await page.goto(`${origin}/demo.html${path}?view=gantt`, {waitUntil: 'domcontentloaded'});
    }
    const bar = page.getByRole('button', {name: /^Modifier Valider le cheminement piéton · du /});
    const refresh = page.getByRole('button', {name: 'Actualiser le planning', exact: true});
    await expect(bar).toBeVisible({timeout: 20000});
    await expect(refresh).toBeEnabled();

    await bar.press('Enter');
    const dialog = page.getByRole('dialog', {name: 'Planifier une action', exact: true});
    await dialog.getByLabel(/^Échéance/).fill('2026-11-28');
    await dialog.getByRole('button', {name: 'Enregistrer les modifications', exact: true}).click();
    await expect(dialog).toHaveCount(0);
    await expect(bar).toHaveAttribute('data-gantt-end', '2026-11-28');

    stallPages = true;
    await refresh.click();
    await expect.poll(() => requestsWaiting).toBeGreaterThan(0);
    await expect(refresh).toBeDisabled();
    const alert = page.getByRole('alert').filter({hasText: 'Le serveur met trop de temps à répondre'});
    await expect(alert).toBeVisible({timeout: 16000});
    await expect(refresh).toBeEnabled();
    await expect(bar).toHaveAttribute('data-gantt-end', '2026-11-28');
    await capture('01-delai-depasse');

    stallPages = false;
    const retry = scope === 'global' ? 'Réessayer' : 'Actualiser les actions';
    await alert.getByRole('button', {name: retry, exact: true}).click();
    release();
    await expect(refresh).toBeEnabled({timeout: 15000});
    await expect(alert).toHaveCount(0);
    await expect(bar).toHaveAttribute('data-gantt-end', '2026-11-28');
    await capture('02-planning-repris');

    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(bar).toHaveAttribute('data-gantt-end', '2026-11-28', {timeout: 20000});
    await expect(refresh).toBeEnabled();
    await capture('03-dates-rechargees');
    assert.deepEqual(result.blockedWrites, []);
    assert.deepEqual(result.pageErrors, []);
    result.ok = true;
  } catch (failure) {
    result.error = failure.message;
    result.ok = false;
    process.exitCode = 1;
    await capture('echec').catch(() => {});
  } finally {
    release();
    await context.close();
  }
}

const browser = await chromium.launch({channel: 'chrome'});
try { await Promise.all([[1920, 1080], [390, 844]].map(viewport => checkRecovery(browser, ...viewport))); }
finally {
  await browser.close();
  await writeFile(join(output, 'resultats.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
}
