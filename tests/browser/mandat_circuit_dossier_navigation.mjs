import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin) throw new Error('Usage: node tests/browser/mandat_circuit_dossier_navigation.mjs ORIGIN [CAPTURES]');
if (output) await mkdir(output, { recursive: true });

const order = 'ARR-2026-019';
const purchase = 'MP-2026-008';
const orderTitle = /Arrêté Municipal.*Quai des Roseaux/i;
const purchaseTitle = /Marché public/i;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const results = await Promise.allSettled([{ width: 1920, height: 1080 }, { width: 390, height: 844 }].map(async viewport => {
    const context = await browser.newContext({ viewport, locale: 'fr-FR', serviceWorkers: 'block' });
    try {
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      const page = await context.newPage();
      const main = page.getByRole('main');
      const sections = page.getByRole('navigation', { name: 'Sections des circuits' });

      await page.goto(new URL('/demo.html#/workflows', origin).href);
      await main.getByRole('button', { name: new RegExp('^' + order) }).click();
      await main.getByRole('heading', { name: orderTitle, level: 1 }).waitFor();
      if (output) await page.screenshot({path:resolve(output, `validation-${viewport.width}.png`)});

      await sections.getByRole('link', { name: 'Suivi', exact: true }).click();
      await page.locator('#dossier-flow-title').waitFor();
      if (output) await page.screenshot({path:resolve(output, `suivi-${viewport.width}.png`)});
      assert.match(await page.locator('#dossier-flow-title').innerText(), orderTitle,
        `Le suivi conserve le dossier ouvert en validation à ${viewport.width}px`);
      assert.equal(new URL(page.url()).hash, '#/workflows/suivi?dossier=' + order);

      if (viewport.width === 390) {
        await main.getByRole('combobox', { name: 'Dossier', exact: true }).selectOption(purchase);
      } else {
        await main.getByRole('button', { name: new RegExp('^' + purchase) }).click();
      }
      await main.getByRole('heading', { name: purchaseTitle, level: 1 }).waitFor();
      await sections.getByRole('link', { name: 'À valider', exact: true }).click();
      await main.getByRole('heading', { name: purchaseTitle, level: 1 }).waitFor();
      assert.equal(new URL(page.url()).hash, '#/workflows?dossier=' + purchase);
      if (output) await page.screenshot({path:resolve(output, `retour-validation-${viewport.width}.png`)});
      console.log(`Le dossier courant est conservé dans les deux sens à ${viewport.width}px`);
    } finally {
      await context.close();
    }
  }));
  const failures = results.filter(result => result.status === 'rejected');
  for (const failure of failures) console.error(failure.reason);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
