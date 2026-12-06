import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from 'playwright/test';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_circuit_decisions.mjs ORIGIN CAPTURES');
if (new URL(origin).hostname !== '127.0.0.1') throw new Error('Run this scenario on a local Mandat demo.');
await mkdir(output, {recursive: true});

const circuitName = 'Instruction de voirie fictive';
const check = 'Contrôler le dossier';
const correction = 'Compléter la demande';
const finish = 'Instruire la demande';
const reason = 'Le plan de circulation doit être complété.';
const corrected = 'Plan fictif joint et relu.';
const measurements = [];

async function checkCircuit(browser, width, height) {
  const context = await browser.newContext({viewport: {width, height}, isMobile: width < 600, hasTouch: width < 600,
    locale: 'fr-FR', serviceWorkers: 'block'});
  const result = {width, height, apiWrites: [], pageErrors: [], failedResponses: [], captures: []};
  measurements.push(result);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const capture = async name => {
    const file = `${name}-${width}.png`;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path: join(output, file), animations: 'disabled'});
    result.captures.push(file);
  };
  try {
    page.on('pageerror', failure => result.pageErrors.push(failure.message));
    page.on('response', response => {
      if (response.status() >= 400 && new URL(response.url()).origin === origin) {
        result.failedResponses.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
        result.apiWrites.push(`${request.method()} ${url.pathname}`);
        return route.abort();
      }
      return url.origin === origin || url.protocol === 'blob:' || url.protocol === 'data:' ? route.continue() : route.abort();
    });
    await page.goto(`${origin}/demo.html#/concepteur`);
    await page.getByRole('link', {name: 'Créer un circuit', exact: true}).click();
    const name = page.getByRole('textbox', {name: 'Nom du circuit', exact: true});
    await name.fill(circuitName);
    const rows = page.locator('.circuit-draft-steps > li');
    for (const [index, title, role] of [[0, check, 'Accueil'], [1, correction, 'Secrétariat'], [2, finish, 'Voirie']]) {
      await page.getByRole('button', {name: 'Ajouter une étape', exact: true}).click();
      await expect(rows.nth(index).getByLabel('Intitulé', {exact: true})).toBeFocused();
      await rows.nth(index).getByLabel('Intitulé', {exact: true}).fill(title);
      await rows.nth(index).getByLabel('Fonction responsable', {exact: true}).fill(role);
    }
    await page.getByRole('button', {name: 'Descendre l’étape 2', exact: true}).click();
    await expect(rows.nth(1).getByLabel('Intitulé', {exact: true})).toHaveValue(finish);
    await page.getByRole('button', {name: 'Monter l’étape 3', exact: true}).click();
    await expect(rows.nth(1).getByLabel('Intitulé', {exact: true})).toHaveValue(correction);
    result.reorder = true;

    await rows.nth(1).getByText('Ajouter une question', {exact: true}).click();
    await rows.nth(1).getByLabel('Question posée lors du test').fill('Quel complément a été ajouté ?');
    await rows.nth(1).getByRole('checkbox', {name: 'Réponse obligatoire'}).check();
    const first = rows.first();
    const addDecision = first.getByRole('button', {name: 'Ajouter une décision', exact: true});
    await expect(addDecision).toBeVisible();
    await addDecision.press('Enter');
    const approveRoute = first.getByLabel('Si validé', {exact: true});
    const returnRoute = first.getByLabel('Si retourné', {exact: true});
    await expect(approveRoute).toBeFocused();
    await approveRoute.selectOption({label: `3. ${finish}`});
    await returnRoute.selectOption({label: `2. ${correction}`});
    await page.reload({waitUntil: 'domcontentloaded'});
    await expect(name).toHaveValue(circuitName, {timeout: 15000});
    await expect(approveRoute.locator('option:checked')).toHaveText(`3. ${finish}`);
    await expect(returnRoute.locator('option:checked')).toHaveText(`2. ${correction}`);
    result.reload = true;
    await first.locator('fieldset').scrollIntoViewIfNeeded();
    await capture('01-regles');

    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', {name: 'Télécharger le modèle BPMN', exact: true}).click();
    const bpmn = await readFile(await (await downloaded).path(), 'utf8');
    const model = await page.evaluate(markup => {
      const document = new DOMParser().parseFromString(markup, 'application/xml');
      const ns = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
      const nodes = name => [...document.getElementsByTagNameNS(ns, name)];
      const gateway = nodes('exclusiveGateway')[0];
      return {
        parseError: document.querySelector('parsererror') !== null,
        executable: nodes('process')[0]?.getAttribute('isExecutable'),
        tasks: nodes('userTask').map(node => node.getAttribute('name')),
        exits: nodes('sequenceFlow').filter(node => node.getAttribute('sourceRef') === gateway?.id)
          .map(node => ({target: node.getAttribute('targetRef'), label: node.getAttribute('name')})),
      };
    }, bpmn);
    assert.deepEqual(model, {parseError: false, executable: 'false', tasks: [check, correction, finish],
      exits: [{target: 'Task_3', label: 'Validé'}, {target: 'Task_2', label: 'Retourné'}]});
    result.bpmn = true;

    const run = page.getByRole('button', {name: 'Tester le circuit', exact: true});
    const done = page.getByRole('heading', {name: 'Test terminé', exact: true});
    const trace = page.locator('.circuit-run-results > li');
    const chosenStages = () => trace.locator('strong').allTextContents();
    await run.click();
    await expect(page.getByRole('heading', {name: check, exact: true})).toBeFocused();
    await page.getByRole('button', {name: 'Valider', exact: true}).click();
    await expect(page.getByRole('heading', {name: finish, exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Terminer le test', exact: true}).click();
    await expect(done).toBeVisible();
    assert.deepEqual(await chosenStages(), [check, finish]);
    await capture('02-validation');
    result.approve = true;

    await page.getByRole('button', {name: 'Recommencer le test', exact: true}).click();
    const sendBack = page.getByRole('button', {name: 'Retourner pour complément', exact: true});
    await sendBack.click();
    await expect(page.getByRole('alert')).toHaveText('Indiquez le motif du retour.');
    const reasonField = page.getByRole('textbox', {name: /^Motif du retour/});
    await expect(reasonField).toBeFocused();
    await capture('03-motif-requis');
    await reasonField.fill(reason);
    await sendBack.click();
    await expect(page.getByRole('heading', {name: correction, exact: true})).toBeVisible();
    const next = page.getByRole('button', {name: 'Étape suivante', exact: true});
    await next.click();
    await expect(page.getByRole('heading', {name: correction, exact: true})).toBeVisible();
    await page.getByRole('textbox', {name: /^Quel complément a été ajouté/}).fill(corrected);
    await next.click();
    await expect(page.getByRole('heading', {name: finish, exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Terminer le test', exact: true}).click();
    await expect(done).toBeVisible();
    assert.deepEqual(await chosenStages(), [check, correction, finish]);
    await expect(trace.first()).toContainText(reason);
    await expect(trace.nth(1)).toContainText(corrected);
    await capture('04-correction-terminee');
    result.returnAndCorrection = true;

    const newTab = await context.newPage();
    await newTab.goto(`${origin}/demo.html#/concepteur`, {waitUntil: 'domcontentloaded'});
    assert.equal(await newTab.evaluate(() => sessionStorage.getItem('mandat:circuit-draft:v1')), null);
    await expect(newTab.getByRole('link', {name: 'Créer un circuit', exact: true})).toBeVisible({timeout: 15000});
    await newTab.close();
    result.tabIsolation = true;

    const person = page.getByRole('combobox', {name: 'Personne', exact: true});
    await person.selectOption('commission-3');
    await expect(done).toHaveCount(0);
    await page.goto(`${origin}/demo.html#/concepteur?draft=1`);
    await expect(person).toHaveValue('commission-3');
    await expect(page.getByRole('main')).toBeVisible({timeout: 15000});
    await expect(page.getByRole('textbox', {name: 'Nom du circuit', exact: true})).toHaveCount(0);
    await expect(page.getByRole('link', {name: 'Créer un circuit', exact: true})).toHaveCount(0);
    await capture('05-travaux-consultation');
    result.profileRestriction = true;
    assert.deepEqual(result.apiWrites, []);
    assert.deepEqual(result.pageErrors, []);
    assert.deepEqual(result.failedResponses, []);
    result.ok = true;
  } catch (failure) {
    result.ok = false;
    result.error = failure.message;
    result.hash = new URL(page.url()).hash;
    process.exitCode = 1;
    await capture('echec').catch(() => {});
  } finally { await context.close(); }
}

const browser = await chromium.launch({channel: 'chrome'});
try { await Promise.all([[1920, 1080], [390, 844]].map(viewport => checkCircuit(browser, ...viewport))); }
finally {
  await browser.close();
  await writeFile(join(output, 'resultats.json'), JSON.stringify(measurements, null, 2));
  console.log(JSON.stringify(measurements, null, 2));
}
