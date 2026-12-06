import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_presentation_links.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive: true});

const browser = await chromium.launch({channel: 'chrome'});
try {
  for (const viewport of [{width: 390, height: 844}, {width: 1920, height: 1080}]) {
    const context = await browser.newContext({locale: 'fr-FR', viewport});
    try {
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(new URL('/', origin).href);
      await page.getByRole('link', {name: /Ouvrir le Gantt/i}).click();
      const planning = page.getByRole('heading', {name: /^Planning/});
      await expect(planning).toBeVisible();
      const selectedGantt = page.getByRole('button', {name: 'Gantt', exact: true});
      await page.screenshot({path: join(output, `presentation-vers-gantt-${viewport.width}.png`), animations: 'disabled'});
      assert.equal(await selectedGantt.getAttribute('aria-pressed'), 'true', 'Le lien Ouvrir le Gantt doit afficher le Gantt');
      await expect(page.getByRole('region', {name: 'Planning de novembre 2026'})).toBeVisible();
      console.log(`Accès au Gantt depuis la présentation vérifié à ${viewport.width}px`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
