import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin) throw new Error('Usage: node tests/browser/mandat_profile_transition.mjs ORIGIN [CAPTURES]');
if (output) await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    try {
      const page = await context.newPage();
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      await page.goto(new URL('/demo.html#/', origin).href);
      await page.getByRole('heading', { name: /Bonjour Nora/ }).waitFor();
      const person = page.getByRole('combobox', { name: 'Personne', exact: true });
      const financeProjects = url => url.pathname === '/api/v1/projects'
        && url.searchParams.get('commission_id') === 'commission-1';

      let releaseRequest;
      const hold = new Promise(resolve => { releaseRequest = resolve; });
      await page.route(financeProjects, async route => {
        await hold;
        await route.continue();
      }, { times: 1 });
      try {
        const delayed = page.waitForRequest(request => financeProjects(new URL(request.url())), { timeout: 5000 });
        await person.selectOption('commission-1');
        await delayed;
        await page.getByRole('status').filter({ hasText: 'Ouverture de l’espace de Louise Mireval…' }).waitFor({ timeout: 5000 });
        assert.equal(await person.isVisible(), true);
        assert.equal(await person.isDisabled(), true);
        assert.equal(await page.getByRole('heading', { name: /Bonjour Nora/ }).isVisible(), true);
        if (output) await page.screenshot({ path: resolve(output, `profil-chargement-${viewport.width}.png`) });
      } finally {
        releaseRequest();
      }

      await page.getByRole('heading', { name: /Bonjour Louise/ }).waitFor();
      assert.equal(await person.inputValue(), 'commission-1');
      assert.equal(await person.isEnabled(), true);
      assert.equal(await page.getByText('Ouverture de l’espace de Louise Mireval…').count(), 0);
      if (output) await page.screenshot({ path: resolve(output, `profil-finances-${viewport.width}.png`) });

      await page.route(url => url.pathname === '/api/v1/projects' && url.searchParams.get('commission_id') === 'commission-4',
        route => route.fulfill({ status: 503, json: { detail: 'Indisponibilité de recette' } }), { times: 1 });
      await person.selectOption('commission-4');
      await page.getByRole('alert').filter({ hasText: 'Ce profil n’a pas pu être chargé.' }).waitFor({ timeout: 5000 });
      assert.equal(await person.inputValue(), 'commission-1');
      assert.equal(await page.getByRole('heading', { name: /Bonjour Louise/ }).isVisible(), true);
      await person.selectOption('commission-4');
      await page.getByRole('heading', { name: /Bonjour Célia/ }).waitFor();
      assert.equal(await person.inputValue(), 'commission-4');
      console.log(`Transition et reprise après erreur vérifiées à ${viewport.width}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
