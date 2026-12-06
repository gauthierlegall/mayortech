import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_gantt_labels.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive: true});

const results = [];
const browser = await chromium.launch({channel: 'chrome'});
try {
  for (const [width, height] of [[1920, 1080], [390, 844]]) {
    const context = await browser.newContext({
      viewport: {width, height}, isMobile: width === 390, hasTouch: width === 390,
      locale: 'fr-FR', timezoneId: 'Europe/Paris',
    });
    const blockedWrites = [];
    const pageErrors = [];
    const result = {width, height, blockedWrites, pageErrors};
    results.push(result);
    try {
      await context.route('**/api/**', route => {
        const request = route.request();
        if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
        blockedWrites.push(new URL(request.url()).pathname);
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', failure => pageErrors.push(failure.message));
      await page.goto(new URL('/demo.html#/', origin).href);
      await page.getByRole('combobox', {name: 'Personne', exact: true}).selectOption('commission-3');
      await page.getByRole('heading', {name: 'Accueil Travaux'}).waitFor();
      await page.getByRole('link', {name: 'Ouvrir le Gantt', exact: true}).click();
      const action = 'Valider le cheminement piéton';
      const row = page.locator('.gantt-line').filter({has: page.getByRole('button', {name: action, exact: true})});
      const bar = row.getByRole('button', {name: /^Modifier Valider le cheminement piéton · du /});
      await bar.waitFor();
      await page.evaluate(() => document.fonts.ready);
      await bar.scrollIntoViewIfNeeded();
      const label = row.locator('.gantt-action-label');
      const initialBackground = await label.evaluate(node => getComputedStyle(node).backgroundColor);
      let hoveredBackground;
      if (width === 1920) {
        await bar.hover();
        hoveredBackground = await label.evaluate(node => getComputedStyle(node).backgroundColor);
        await page.mouse.move(0, 0);
      }
      await row.getByRole('button', {name: action, exact: true}).focus();
      await page.keyboard.press('Tab');
      const evidence = await bar.evaluate(node => {
        const text = node.querySelector('.gantt-bar-text').getBoundingClientRect();
        const start = node.querySelector('[data-gantt-edge="start"]').getBoundingClientRect();
        const end = node.querySelector('[data-gantt-edge="end"]').getBoundingClientRect();
        const startDay = Date.parse(node.dataset.ganttStart);
        const endDay = Date.parse(node.dataset.ganttEnd);
        const duration = (endDay - startDay) / 86_400_000 + 1;
        const dayWidth = node.closest('.gantt-track').querySelector('.gantt-cell').getBoundingClientRect().width;
        return {
          title: node.title, label: node.getAttribute('aria-label'), focused: node === document.activeElement,
          startGap: text.left - start.right, endGap: end.left - text.right,
          barWidth: node.getBoundingClientRect().width, duration, dayWidth,
        };
      });
      const focusedBackground = await label.evaluate(node => getComputedStyle(node).backgroundColor);
      result.evidence = {...evidence, initialBackground, hoveredBackground, focusedBackground};
      result.capture = `libelle-gantt-${width}.png`;
      await page.screenshot({path: join(output, result.capture), animations: 'disabled'});
      assert.deepEqual(blockedWrites, []);
      assert.deepEqual(pageErrors, []);
      assert.match(evidence.title, /^Valider le cheminement piéton · du /);
      assert.equal(evidence.label, 'Modifier ' + evidence.title);
      assert.ok(evidence.focused, 'Le clavier atteint la barre');
      assert.ok(evidence.startGap >= 0 && evidence.endGap >= 0, 'Le texte et les poignées occupent des zones distinctes');
      assert.equal(evidence.duration, 4);
      assert.ok(Math.abs(evidence.barWidth + 4 - evidence.duration * evidence.dayWidth) < 1, 'La barre garde une largeur calculée à partir des quatre jours et de ses marges');
      if (width === 1920) assert.notEqual(hoveredBackground, initialBackground, 'La colonne fixe révèle la ligne de la barre au survol');
      assert.notEqual(focusedBackground, initialBackground, 'La colonne fixe révèle la ligne de la barre au focus clavier');
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', {name: 'Planifier une action', exact: true});
      await dialog.waitFor();
      result.actionOpenedByKeyboard = await dialog.getByLabel('Action à planifier').locator('option:checked').innerText();
      assert.equal(result.actionOpenedByKeyboard, action);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state: 'hidden'});
      result.ok = true;
    } catch (failure) {
      result.ok = false;
      result.error = failure.message;
      process.exitCode = 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(join(output, 'resultats.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
}
