import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_circuit_profile_relay.mjs ORIGIN CAPTURES');
await mkdir(output, {recursive:true});

const order = /Arrêté Municipal.*Quai des Roseaux/i;
const market = /Marché Public.*Réhabilitation Énergétique/i;
const unavailable = 'Circuit indisponible pour ce profil';
const browser = await chromium.launch({channel:'chrome'});
try {
  for (const viewport of [{width:1920,height:1080}, {width:390,height:844}]) {
    const context = await browser.newContext({locale:'fr-FR',viewport});
    const writes = [];
    try {
      await context.route('**/api/**', route => {
        const request=route.request();
        if (['GET','HEAD','OPTIONS'].includes(request.method())) return route.continue();
        writes.push(request.method()); return route.abort();
      });
      const page = await context.newPage();
      const go = path => page.goto(new URL('/demo.html#'+path,origin).href);
      await go('/');
      const person = page.getByRole('combobox',{name:'Personne',exact:true});
      await person.selectOption('commission-3');
      await expect(page.getByRole('heading',{name:'Accueil Travaux'})).toBeVisible();
      await go('/workflows/suivi?dossier=ARR-2026-019');
      await expect(page.getByRole('heading',{name:order})).toBeVisible();

      await person.selectOption('elu-maire');
      await expect(person).toHaveValue('elu-maire');
      await expect(page.getByRole('heading',{name:order})).toBeVisible();
      await expect(page).toHaveURL(/#\/workflows\/suivi\?dossier=ARR-2026-019$/);
      await page.screenshot({path:join(output,`circuit-relais-travaux-maire-${viewport.width}.png`),animations:'disabled'});

      await go('/');
      await expect(page.getByRole('heading',{name:'Espace élu'})).toBeVisible();
      await go('/workflows?dossier=ARR-2026-019');
      await expect(page.getByRole('heading',{name:order})).toBeVisible();
      await page.screenshot({path:join(output,`circuit-autorise-${viewport.width}.png`),animations:'disabled'});

      await person.selectOption('commission-1');
      await expect(person).toHaveValue('commission-1');
      await expect(page.getByRole('heading',{name:unavailable})).toBeVisible();
      await go('/');
      await expect(page.getByRole('heading',{name:'Bonjour Louise'})).toBeVisible();
      for (const [view,url] of [
        ['validation','/workflows?dossier=ARR-2026-019'],
        ['suivi','/workflows/suivi?dossier=ARR-2026-019'],
      ]) {
        await go(url);
        const title = page.getByRole('heading',{level:1}).filter({visible:true}).last();
        await expect(title).not.toHaveText('Bonjour Louise');
        await page.screenshot({path:join(output,`circuit-non-partage-${view}-${viewport.width}.png`),animations:'disabled'});
        await expect(title).toHaveText(unavailable);
        await expect(page.getByRole('heading',{name:market})).toHaveCount(0);
        await page.getByRole('link',{name:'Voir les circuits de ce profil'}).click();
        await expect(page.getByRole('heading',{name:market})).toBeVisible();
      }

      await go('/workflows');
      await expect(page.getByRole('heading',{name:market})).toBeVisible();
      await person.selectOption('elu-maire');
      await expect(person).toHaveValue('elu-maire');
      await expect(page).toHaveURL(/#\/workflows\?dossier=MP-2026-008$/);
      await expect(page.getByRole('heading',{name:market})).toBeVisible();
      await page.screenshot({path:join(output,`circuit-relais-finances-maire-${viewport.width}.png`),animations:'disabled'});
      assert.deepEqual(writes,[]);
      console.log(`Accès partagé et lien hors périmètre vérifiés à ${viewport.width}px`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
