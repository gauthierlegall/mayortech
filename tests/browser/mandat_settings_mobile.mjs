import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin) throw new Error('Usage: node tests/browser/mandat_settings_mobile.mjs ORIGIN [CAPTURES]');
if (output) await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const viewport of [{ width: 390, height: 640 }, { width: 1920, height: 1080 }]) {
    const context = await browser.newContext({ viewport, locale: 'fr-FR', serviceWorkers: 'block' });
    try {
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(new URL('/demo.html#/parametres?section=structure', origin).href);
      const section = page.getByRole('region', { name: 'Enrôlement', exact: true });
      const organigram = section.getByRole('link', { name: 'Voir l’organigramme' });
      await organigram.waitFor();
      const footer = page.getByRole('navigation', { name: 'Navigation rapide', exact: true });
      const visibleBottom = await footer.isVisible() ? (await footer.boundingBox())?.y ?? viewport.height : viewport.height;
      const action = await organigram.boundingBox();
      if (output) await page.screenshot({ path: resolve(output, `parametres-enrolement-${viewport.width}.png`) });
      assert.ok(action && action.y + action.height <= visibleBottom,
        `Le lien vers l’organigramme doit être visible à l’ouverture (${viewport.width}px)`);

      const mobileSections = page.getByRole('combobox', { name: 'Section des paramètres', exact: true });
      if (viewport.width === 390) {
        assert.equal(await mobileSections.inputValue(), 'enrolement');
        await mobileSections.selectOption('connexions');
      } else {
        assert.equal(await mobileSections.count(), 0);
        const desktopSections = page.getByRole('navigation', { name: 'Sections des paramètres', exact: true });
        await desktopSections.getByRole('button', { name: 'Connexions', exact: true }).click();
      }
      await page.getByRole('heading', { name: 'Messagerie Outlook', level: 2 }).waitFor();
      assert.match(new URL(page.url()).hash, /section=connexions$/);
      if (output) await page.screenshot({ path: resolve(output, `parametres-connexions-${viewport.width}.png`) });
      console.log(`Accès aux paramètres vérifié à ${viewport.width} × ${viewport.height}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
