import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_reload_recovery.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive:true});

const browser = await chromium.launch({channel:'chrome'});
try {
  for (const viewport of [{width:390,height:844}, {width:1920,height:1080}]) {
    const context = await browser.newContext({locale:'fr-FR', viewport});
    let recover = false;
    const writes = [];
    try {
      await context.route('**/api/**', route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (!['GET','HEAD','OPTIONS'].includes(request.method())) {
          writes.push(request.method() + ' ' + path);
          return route.abort();
        }
        if (!recover && path === '/api/v1/session') {
          return route.fulfill({status:503, json:{detail:'L’espace est temporairement indisponible.'}});
        }
        return route.continue();
      });
      const page = await context.newPage();
      const destination = new URL('/demo.html#/chantiers/TRV-2026-014?view=documents',origin).href;
      await page.goto(destination);
      await expect(page.getByRole('heading', {name:'La page n’a pas pu être ouverte'})).toBeVisible({timeout:15000});
      await page.screenshot({path:join(output,`dossier-interrompu-${viewport.width}.png`),animations:'disabled'});

      recover = true;
      await page.getByRole('button',{name:'Réessayer',exact:true}).click();
      await expect(page.getByRole('heading',{name:/Parvis de l.école des Alizés/})).toBeVisible({timeout:15000});
      await expect(page.getByRole('tab',{name:/Documents/})).toHaveAttribute('aria-selected','true');
      assert.equal(page.url(), destination);
      assert.deepEqual(writes, []);
      await page.screenshot({path:join(output,`dossier-retrouve-${viewport.width}.png`),animations:'disabled'});
      console.log(`Lien direct repris à ${viewport.width} px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
