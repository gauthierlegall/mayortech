import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_agenda_event_retry.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive:true});

const title = 'Visite du parvis avec le service scolaire';
const failure = 'Le rendez-vous est temporairement indisponible.';
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const viewport of [{width:390,height:844}, {width:1920,height:1080}]) {
    const context = await browser.newContext({locale:'fr-FR', viewport});
    const writes = [];
    let recover = false;
    let failures = 0;
    let finishInitialLoad;
    const initialLoad = new Promise(resolve => {finishInitialLoad = resolve;});
    try {
      await context.route('**/api/**', async route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (!['GET','HEAD','OPTIONS'].includes(request.method())) {
          writes.push(request.method() + ' ' + path);
          return route.abort();
        }
        if (!recover && /\/calendars\/events\/[^/]+$/.test(path)) {
          failures += 1;
          await initialLoad;
          return route.fulfill({status:503, json:{detail:failure}});
        }
        return route.continue();
      });
      const page = await context.newPage();
      await page.goto(new URL('/demo.html#/', origin).href);
      await page.getByRole('combobox', {name:'Personne', exact:true}).selectOption('commission-3');
      await expect(page.getByRole('heading', {name:'Accueil Travaux'})).toBeVisible();
      await page.getByRole('link', {name:title}).click();
      await expect(page.locator('.agenda-calendar')).toHaveAttribute('aria-busy','false');
      finishInitialLoad();
      const alert = page.getByRole('alert').filter({hasText:failure});
      await expect(alert).toBeVisible();
      assert.ok(failures > 0);
      await page.screenshot({path:join(output,`agenda-indisponible-${viewport.width}.png`),animations:'disabled'});

      recover = true;
      await alert.getByRole('button', {name:/Réessayer/}).click();
      const appointment = page.getByRole('dialog', {name:title});
      await expect(appointment).toBeVisible();
      await expect(alert).toHaveCount(0);
      await expect(appointment.getByRole('link',{name:'Ouvrir le planning du chantier'})).toBeVisible();
      await page.screenshot({path:join(output,`agenda-rendez-vous-${viewport.width}.png`),animations:'disabled'});

      await page.keyboard.press('Escape');
      await expect(appointment).toBeHidden();
      await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/calendars/events')),
        page.getByRole('button', {name:'Actualiser les rendez-vous'}).click(),
      ]);
      await expect(appointment).toBeHidden();
      assert.deepEqual(writes, []);
      console.log(`Rendez-vous rouvert après une panne à ${viewport.width} px`);
    } finally {
      finishInitialLoad();
      await context.close();
    }
  }
} finally {
  await browser.close();
}
