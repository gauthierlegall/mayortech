import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_assistant_example.mjs ORIGIN CAPTURES');
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'fr-FR' });
    const blockedWrites = [];
    const apiErrors = [];
    try {
      await context.route('**/api/**', route => {
        if (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) return route.continue();
        blockedWrites.push(new URL(route.request().url()).pathname);
        return route.abort();
      });
      const page = await context.newPage();
      page.on('response', response => {
        if (new URL(response.url()).pathname.startsWith('/api/') && !response.ok()) apiErrors.push(response.status());
      });
      await page.goto(origin + '/demo.html#/chantiers/TRV-2026-014');
      const launch = page.getByRole('button', { name: /Assistant du (chantier|dossier)/ });
      await launch.click();
      const popup = page.getByRole('dialog', { name: 'Assistant', exact: true });
      await popup.getByRole('button', { name: 'Quelle est la prochaine action ?' }).click({ timeout: 5000 });
      await popup.getByText('Valider le cheminement piéton', { exact: true }).waitFor();
      assert.equal(await popup.getByRole('textbox').count(), 0);
      assert.equal(await popup.getByRole('link', { name: 'Ouvrir mon espace privé' }).getAttribute('href'), '/connexion.html');
      await page.screenshot({ path: join(output, `assistant-prochaine-action-${viewport.width}.png`) });
      await popup.getByRole('link', { name: 'Voir le dossier source' }).click();
      await popup.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: /Parvis de l.école des Alizés/ }).waitFor();
      assert.deepEqual(blockedWrites, []);
      assert.deepEqual(apiErrors, []);
      console.log(`Exemple assistant et lien source vérifiés à ${viewport.width}px`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
