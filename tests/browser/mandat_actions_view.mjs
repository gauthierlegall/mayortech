import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_actions_view.mjs ORIGIN OUTPUT');
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];

try {
  for (const [width, height] of [[1920, 1080], [390, 844]]) {
    const mobile = width === 390;
    const context = await browser.newContext({
      locale: 'fr-FR', viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1,
    });
    try {
      await context.route('**/api/**', route =>
        ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(new URL('/demo.html#/', origin).href);
      await page.getByRole('combobox', { name: 'Personne', exact: true }).selectOption('commission-3');
      await page.getByRole('heading', { name: 'Accueil Travaux', exact: true }).waitFor();
      await page.goto(new URL('/demo.html#/actions', origin).href);
      const switcher = page.locator('.action-list-switch');
      const table = switcher.getByRole('button', { name: /^Table(au)?$/ });
      const kanban = switcher.getByRole('button', { name: 'Kanban', exact: true });
      const actionsTable = page.getByRole('region', { name: 'Tableau des actions' });
      await actionsTable.waitFor();
      await page.evaluate(() => document.fonts.ready);

      const geometry = await switcher.evaluate(group =>
        [...group.querySelectorAll('button')].map(button => {
          const label = [...button.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
          const range = document.createRange();
          range.selectNodeContents(label);
          const text = range.getBoundingClientRect();
          const icon = button.querySelector('svg').getBoundingClientRect();
          const bounds = button.getBoundingClientRect();
          return {
            label: label.textContent.trim(),
            buttonWidth: bounds.width,
            contained: icon.left >= bounds.left - 1 && text.right <= bounds.right + 1,
            iconLeft: icon.left,
            labelRight: text.right,
          };
        }));
      const screenshot = `actions-table-${width}.png`;
      await page.screenshot({ path: join(output, screenshot), animations: 'disabled' });

      const separated = geometry[0].labelRight < geometry[1].iconLeft;
      const defaultTable = await table.getAttribute('aria-pressed') === 'true';
      await kanban.click();
      const actionCard = page.locator('.kanban .action-card').first();
      await actionCard.waitFor();
      const kanbanSelected = await kanban.getAttribute('aria-pressed') === 'true';
      await page.reload();
      await actionCard.waitFor();
      const kanbanPersisted = await kanban.getAttribute('aria-pressed') === 'true';
      await page.screenshot({ path: join(output, `actions-kanban-${width}.png`), animations: 'disabled' });
      await table.click();
      await actionsTable.waitFor();
      results.push({ width, geometry, separated, defaultTable, kanbanSelected, kanbanPersisted });
    } finally {
      await context.close();
    }
  }
  for (const { width, geometry, separated, defaultTable, kanbanSelected, kanbanPersisted } of results) {
    assert.ok(geometry.every(button => button.contained) && separated, `Sélecteur Table/Kanban lisible à ${width}px`);
    assert.ok(defaultTable && kanbanSelected && kanbanPersisted, `Navigation des vues Actions à ${width}px`);
  }
} finally {
  await writeFile(join(output, 'resultats.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
console.log('Sélecteur Actions vérifié à 1920px et 390px.');
