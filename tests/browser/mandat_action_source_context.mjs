import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_action_source_context.mjs ORIGIN OUTPUT');
const faultInjection = new URL(origin).hostname === '127.0.0.1';
await mkdir(output, {recursive:true});

const browser = await chromium.launch({channel:'chrome'});
const results = [];
try {
  for (const viewport of [{width:1920,height:1080},{width:390,height:844}]) {
    const context = await browser.newContext({locale:'fr-FR', viewport, reducedMotion:'reduce'});
    const result = {viewport, checks:[], pageErrors:[], blockedWrites:[]};
    results.push(result);
    let failNextSource = faultInjection;

    await context.route('**/api/**', route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (!['GET','HEAD','OPTIONS'].includes(request.method())) {
        result.blockedWrites.push(request.method() + ' ' + path);
        return route.abort();
      }
      if (failNextSource && request.method() === 'GET' && /\/api\/v1\/sources\/[^/]+$/.test(path)) {
        failNextSource = false;
        return route.fulfill({status:503, json:{detail:'Source temporairement indisponible'}});
      }
      return route.continue();
    });

    try {
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on('pageerror', failure => result.pageErrors.push(failure.message));
      const shot = name => page.screenshot({path:join(output, viewport.width + '-' + name + '.png')});
      const show = path => page.goto(new URL('/demo.html#' + path, origin).href);

      await show('/');
      await page.getByRole('combobox',{name:'Personne',exact:true}).selectOption('commission-3');
      await page.getByRole('heading',{name:'Accueil Travaux'}).waitFor();
      await show('/chantiers/TRV-2026-014?view=table');
      const search = page.getByRole('textbox',{name:'Rechercher une action'});
      await search.fill('cheminement');
      const title = 'Valider le cheminement piéton';
      const row = page.getByRole('button',{name:title,exact:true});
      await row.click();
      const action = page.getByRole('dialog',{name:title,exact:true});
      await action.waitFor();
      const actionUrl = page.url();
      const actionSource = action.getByText('Message lié',{exact:true});
      await actionSource.click();

      const closePreview = page.getByRole('button',{name:'Fermer l’aperçu',exact:true});
      await closePreview.waitFor();
      assert.equal(page.url(), actionUrl, 'L’ouverture de la source ne doit pas quitter l’action.');
      if (faultInjection) {
        const retry = page.getByRole('alert').getByRole('button',{name:'Réessayer',exact:true});
        await retry.waitFor();
        await shot('source-erreur');
        await retry.click();
      }
      await page.locator('.source-plain-text').waitFor();
      await shot('source-action');
      await closePreview.click();
      await action.waitFor();
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Message lié');
      assert.equal(page.url(), actionUrl);
      result.checks.push('La source revient à l’action et rend le focus à son bouton.');

      await page.keyboard.press('Escape');
      await action.waitFor({state:'hidden'});
      assert.equal(await search.inputValue(), 'cheminement');
      assert.ok(await row.isVisible());
      await shot('action-filtree-retrouvee');
      result.checks.push('Le filtre et la ligne de l’action restent en place à la fermeture.');
      if (faultInjection) result.checks.push('La source est consultable après une réponse 503 et une nouvelle tentative.');

      await show('/chantiers/TRV-2026-014');
      await page.getByRole('link',{name:'Ouvrir l’action',exact:true}).click();
      await action.waitFor();
      const deepLink = page.url();
      assert.match(new URL(deepLink).hash, /[?&]action=/);
      await actionSource.click();
      await page.locator('.source-plain-text').waitFor();
      await page.keyboard.press('Escape');
      await action.waitFor();
      assert.equal(page.url(), deepLink);
      result.checks.push('Une action ouverte par son lien direct garde sa référence.');

      await show('/actions');
      await row.click();
      await actionSource.click();
      await page.locator('.source-plain-text').waitFor();
      await closePreview.click();
      await action.waitFor();
      assert.match(new URL(page.url()).hash, /^#\/actions/);
      result.checks.push('La liste générale des actions conserve également son contexte.');

      assert.deepEqual(result.pageErrors, []);
      assert.deepEqual(result.blockedWrites, []);
      result.ok = true;
    } catch (error) {
      result.error = error.message;
    } finally {
      await context.close();
    }
  }
} finally {
  await writeFile(join(output,'resultats.json'), JSON.stringify(results,null,2));
  await browser.close();
}
assert.deepEqual(results.filter(result => !result.ok), []);
console.log('Source de l’action et retour au filtre vérifiés dans Chrome.');
