import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_project_document_navigation.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive:true});

const browser = await chromium.launch({channel:'chrome'});
const results = [];
try {
  for (const viewport of [{width:1920,height:1080},{width:390,height:844}]) {
    const context = await browser.newContext({locale:'fr-FR', viewport, reducedMotion:'reduce'});
    const result = {viewport, checks:[], pageErrors:[], blockedWrites:[]};
    results.push(result);
    await context.route('**/api/**', route => {
      const request = route.request();
      if (['GET','HEAD','OPTIONS'].includes(request.method())) return route.continue();
      result.blockedWrites.push(request.method() + ' ' + new URL(request.url()).pathname);
      return route.abort();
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
      await show('/chantiers/TRV-2026-014');
      const history = page.getByRole('button',{name:/Historique des récapitulatifs/});
      await history.focus();
      await history.press('Enter');
      const summary = page.getByRole('dialog',{name:'Récapitulatifs du chantier'});
      const recap = summary.getByLabel('Texte du récapitulatif');
      await recap.waitFor();
      const latest = await recap.inputValue();
      assert.ok(latest.length > 0);
      assert.equal(await recap.getAttribute('readonly'), '');
      const picker = summary.getByLabel('Version');
      const archive = await picker.getByRole('option',{name:/Version 1/}).getAttribute('value');
      await picker.selectOption(archive);
      await page.waitForFunction(() => !document.querySelector('[role=dialog] textarea')?.disabled);
      assert.notEqual(await recap.inputValue(), latest);
      result.checks.push('Le récapitulatif du chantier et sa version archivée sont consultables.');
      await shot('version-archivee');
      const proof = summary.getByRole('button',{name:'Consulter la preuve',exact:true}).first();
      await proof.click();
      await page.locator('.source-plain-text').waitFor();
      assert.ok((await page.locator('.source-plain-text').textContent()).length > 0);
      await shot('preuve-version');
      await page.getByRole('button',{name:'Fermer l’aperçu',exact:true}).click();
      await summary.waitFor();
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Consulter la preuve'));
      await page.keyboard.press('Escape');
      await summary.waitFor({state:'hidden'});
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Historique des récapitulatifs'), null, {timeout:3000});
      await history.click();
      await recap.waitFor();
      await summary.getByRole('button',{name:'Close',exact:true}).click();
      await summary.waitFor({state:'hidden'});
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('Historique des récapitulatifs'), null, {timeout:3000});
      result.checks.push('Le focus revient à la citation, puis au bouton d’historique à la fermeture.');
      const documents = page.getByRole('tab',{name:/Documents/});
      await documents.click();
      const preview = page.getByRole('tabpanel').getByRole('button',{name:'Plan de circulation provisoire',exact:true});
      await preview.click();
      const documentDialog = page.getByRole('dialog');
      await documentDialog.getByRole('heading',{name:'Plan de circulation provisoire',exact:true}).waitFor();
      await shot('document');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        documentDialog.getByRole('link',{name:/Télécharger/}).first().click(),
      ]);
      assert.ok((await readFile(await download.path())).length > 0);
      result.checks.push('L’aperçu et le téléchargement de l’original sont accessibles dans le dossier.');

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
console.log('Navigation entre versions, citations et documents vérifiée dans Chrome.');
