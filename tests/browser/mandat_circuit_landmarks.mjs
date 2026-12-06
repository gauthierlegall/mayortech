import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin) throw new Error('Usage: node tests/browser/mandat_circuit_landmarks.mjs ORIGIN [CAPTURES]');
if (output) await mkdir(output, { recursive: true });

const trafficOrder = /Arrêté Municipal.*Quai des Roseaux/i;
const views = [
  { name: 'validation', path: '/workflows?dossier=ARR-2026-019', title: trafficOrder },
  { name: 'suivi', path: '/workflows/suivi?dossier=ARR-2026-019', title: trafficOrder },
  { name: 'concepteur', path: '/concepteur', title: 'Concepteur' },
  { name: 'brouillon', path: '/concepteur?draft=1', title: 'Nouveau circuit' },
];

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'fr-FR', serviceWorkers: 'block' });
    try {
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      const page = await context.newPage();
      const main = page.getByRole('main');

      await page.goto(new URL('/demo.html#/', origin).href);
      await page.getByRole('heading', { name: 'Bonjour Nora', level: 1 }).waitFor();
      if (viewport.width === 390) await page.getByRole('button', { name: 'Ouvrir la navigation' }).click();
      const navigation = page.getByRole('navigation', { name: 'Navigation principale' });
      await navigation.getByRole('link', { name: 'Circuits', exact: true }).click();
      await page.getByRole('searchbox', { name: 'Rechercher un dossier de validation' }).waitFor();
      assert.match(new URL(page.url()).hash, /^#\/workflows/);
      if (output) await page.screenshot({ path: resolve(output, `navigation-dgs-circuits-${viewport.width}.png`) });

      const sections = page.getByRole('navigation', { name: 'Sections des circuits' });
      await sections.getByRole('link', { name: 'Suivi', exact: true }).click();
      if (viewport.width === 390) {
        await page.getByRole('combobox', { name: 'Dossier', exact: true }).selectOption('ARR-2026-019');
      } else {
        await page.getByRole('button', { name: /^ARR-2026-019/ }).click();
      }
      await page.getByRole('heading', { name: trafficOrder }).waitFor();
      await page.getByRole('button', { name: /Étape 1.*Agent instructeur/ }).press('Enter');
      await page.getByRole('heading', { name: 'Agent instructeur', level: 2 }).waitFor();
      if (output) await page.screenshot({ path: resolve(output, `navigation-dgs-etape-${viewport.width}.png`) });

      const person = page.getByRole('combobox', { name: 'Personne', exact: true });
      await person.selectOption('elu-maire');
      await main.getByRole('heading', { name: 'Espace élu', level: 1 }).waitFor();
      const council = main.getByRole('link', { name: /^Séances du conseil/ });
      await council.waitFor();
      if (output) await page.screenshot({ path: resolve(output, `navigation-maire-accueil-${viewport.width}.png`) });
      await council.click();
      await page.getByRole('heading', { name: /séance ordinaire/i, level: 1 }).waitFor();
      assert.equal(new URL(page.url()).hash, '#/seances');
      if (output) await page.screenshot({ path: resolve(output, `navigation-maire-conseil-${viewport.width}.png`) });

      await person.selectOption('all');
      await page.getByRole('heading', { name: 'Bonjour Nora', level: 1 }).waitFor();
      console.log(`Accès DGS aux circuits et Maire au conseil vérifiés à ${viewport.width}px`);

      for (const view of views) {
        await page.goto(new URL('/demo.html#' + view.path, origin).href);
        await page.getByRole('heading', { name: view.title, exact: true }).waitFor();
        assert.equal(await main.count(), 1, `Un contenu principal sur la vue ${view.name}`);
        assert.equal(await main.getByRole('heading', { name: view.title, level: 1, exact: true }).count(), 1,
          `Titre principal identifié sur la vue ${view.name}`);
        if (output) await page.screenshot({ path: resolve(output, `circuits-${view.name}-${viewport.width}.png`) });
      }

      await page.goto(new URL('/demo.html#/workflows/suivi?dossier=PC-2026-042', origin).href);
      await page.getByRole('button', { name: 'Simuler le permis' }).click();
      const simulationTitle = main.getByRole('heading', { name: 'Simulation du permis de construire', level: 1 });
      await simulationTitle.waitFor();
      assert.equal(await main.count(), 1, 'Un contenu principal pendant la simulation');
      if (output) await page.screenshot({ path: resolve(output, `circuits-simulation-${viewport.width}.png`) });
      if (viewport.width === 390) {
        const firstStep = main.getByRole('button', { name: /Guichet & Dépôt Cerfa/ });
        assert.equal(await firstStep.count(), 1, 'La première étape simulée peut être ouverte au clavier');
        await firstStep.press('Enter');
        await main.getByRole('heading', { name: 'Guichet & Dépôt Cerfa 13406*12', level: 2 }).waitFor();
      }

      console.log(`Repères des circuits vérifiés à ${viewport.width}px`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
