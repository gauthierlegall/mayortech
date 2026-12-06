import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_boot.mjs ORIGIN OUTPUT');
await mkdir(output, {recursive: true});

const mainBundle = '**/web/product/assets/app-*.js';
const demoUrl = new URL('/demo.html#/', origin).href;
const result = {};
const browser = await chromium.launch({channel: 'chrome'});
try {
  const context = await browser.newContext({locale: 'fr-FR', viewport: {width: 1920, height: 1080}});
  try {
    let releaseDownload;
    const downloadAllowed = new Promise(resolve => { releaseDownload = resolve; });
    await context.route(mainBundle, async route => {
      await downloadAllowed;
      await route.continue();
    });
    const page = await context.newPage();
    await Promise.all([
      page.waitForRequest(mainBundle, {timeout: 10000}),
      page.goto(demoUrl, {waitUntil: 'commit'}),
    ]);
    await page.waitForFunction(() => document.readyState !== 'loading');
    const opening = page.locator('#root [role=status]').filter({hasText: 'Ouverture de votre espace…'});
    result.initial = await page.locator('#root').innerText();
    result.bootVisible = await opening.isVisible();
    await page.screenshot({path: join(output, '01-demarrage-1920.png'), timeout: 5000});
    releaseDownload();
    await expect(page.getByRole('combobox', {name: 'Personne', exact: true})).toBeVisible({timeout: 20000});
    await expect(opening).toHaveCount(0);
    result.loaded = true;
    assert.ok(result.bootVisible, 'Le chargement est visible avant le téléchargement du module');
  } finally { await context.close(); }

  const blockedContext = await browser.newContext({locale: 'fr-FR', viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  try {
    await blockedContext.route(mainBundle, route => route.abort());
    const page = await blockedContext.newPage();
    await page.goto(demoUrl, {waitUntil: 'load'});
    await expect(page.getByText('Si l’ouverture tarde, actualisez la page.')).toBeVisible();
    await page.screenshot({path: join(output, '02-module-indisponible-390.png')});
    result.recoveryVisible = true;
  } finally { await blockedContext.close(); }

  const noScriptContext = await browser.newContext({javaScriptEnabled: false, viewport: {width: 1920, height: 1080}});
  try {
    const page = await noScriptContext.newPage();
    await page.goto(demoUrl);
    const instructions = page.locator('#root noscript p');
    await expect(instructions).toBeVisible();
    await expect(instructions).toHaveText('Activez JavaScript dans votre navigateur, puis actualisez la page.');
    await expect(page.locator('#root [role=status]')).toBeHidden();
    await page.screenshot({path: join(output, '03-javascript-desactive-1920.png')});
    result.noScriptVisible = true;
  } finally { await noScriptContext.close(); }
  result.ok = true;
} catch (error) {
  result.ok = false;
  result.error = error.message;
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(join(output, 'resultats.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
