import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || new URL(origin).hostname !== '127.0.0.1' || !output) {
  throw new Error('Usage: node tests/browser/mandat_culture_finance_relay.mjs LOOPBACK_ORIGIN OUTPUT');
}
await mkdir(output, {recursive:true});

const browser = await chromium.launch({channel:'chrome', args:['--disable-gpu']});
const report = {checks:[], pageErrors:[], failedApi:[]};
const pages = [];
try {
  const account = async (role, viewport) => {
    const context = await browser.newContext({locale:'fr-FR', viewport, ignoreHTTPSErrors:true, reducedMotion:'reduce'});
    await context.route('**/*', route => {
      const url = route.request().url();
      return url.startsWith(origin + '/') || /^(data:|blob:)/.test(url) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    pages.push({page, role});
    page.setDefaultTimeout(7500);
    page.on('pageerror', failure => report.pageErrors.push(failure.message));
    page.on('response', response => {
      const {pathname} = new URL(response.url());
      if (pathname.startsWith('/api/') && response.status() >= 400) report.failedApi.push({role, pathname, status:response.status()});
    });
    await page.goto(origin + '/_qa/sign-in/' + role);
    const session = await (await page.request.get(origin + '/api/v1/session')).json();
    assert.equal(session.authenticated, true);
    assert.equal(session.actor?.tenant_id, 'keravel-finances-audit-local');
    const postpone = page.getByText('Configurer plus tard',{exact:true});
    await postpone.waitFor({state:'visible', timeout:3000}).catch(()=>{});
    if (await postpone.isVisible()) await postpone.click();
    return page;
  };

  const culture = await account('culture', {width:1920,height:1080});
  const finance = await account('finance', {width:390,height:844});
  const reader = await account('reader', {width:390,height:844});
  const show = (page, path) => page.goto(origin + '/espace.html#' + path);
  const shot = (page, name) => page.screenshot({path:join(output,name+'.png')});
  const dossier = id => '/chantiers/' + id + '?view=culture';
  const get = async (page, path) => {
    const response = await page.request.get(origin + '/api/v1' + path);
    assert.equal(response.status(), 200);
    return response.json();
  };

  async function send(id, motive, revised = false) {
    await show(culture, dossier(id));
    const action = revised ? 'Retransmettre pour arbitrage Finances' : 'Transmettre pour arbitrage Finances';
    await culture.getByRole('button', {name:action,exact:true}).click();
    const dialog = culture.getByRole('dialog',{name:'Transmettre à la Commission Finances'});
    await dialog.locator('textarea').fill(motive);
    const request = culture.waitForRequest(candidate =>
      candidate.method() === 'POST' && candidate.url().endsWith('/transmissions/finance'));
    await dialog.getByRole('button',{name:'Confirmer la transmission'}).click();
    assert.equal((await request).postDataJSON().expected_budget_version, revised ? 2 : 1);
    await dialog.waitFor({state:'hidden'});
    await culture.getByText('Transmis · En attente d’arbitrage',{exact:true}).waitFor();
    return (await get(culture, '/projects/' + id + '/transmissions/finance')).transmission;
  }

  const original = await send('qa-festival','Recette transmission du festival');
  await send('qa-lucioles','Recette transmission des lucioles');
  assert.equal(original.version,1);
  await shot(culture,'1920-culture-transmission');

  await show(finance, '/dossiers?view=arbitration');
  await show(reader, '/dossiers?view=arbitration');
  const selectCase = (page, motive) => page.getByRole('button',{name:new RegExp(motive)}).click();
  await selectCase(finance,'Recette transmission du festival');
  await selectCase(reader,'Recette transmission du festival');
  await reader.getByRole('region',{name:'Décision financière'}).waitFor();
  assert.equal(await reader.getByRole('button',{name:'Enregistrer la décision d’arbitrage'}).count(),0);
  assert.equal((await finance.request.get(origin+'/api/v1/projects/qa-festival')).status(),404);
  assert.equal(await finance.getByRole('link',{name:'Consulter le dossier source'}).count(),0);
  await shot(finance,'390-finances-instantane');
  report.checks.push('Le service destinataire reçoit le budget sans droit de lecture du dossier source. Le lecteur ne peut pas décider.');

  const form = finance.locator('form.decision-form-box');
  const motivation = form.getByLabel('Avis motivé de la Commission Finances');
  const reference = form.getByLabel('Référence de délibération');
  assert.equal(await form.locator('input[type=radio]:checked').count(),0);
  assert.equal(await motivation.inputValue(),'');
  assert.equal(await reference.inputValue(),'');
  assert.ok(await form.getByRole('button',{name:'Enregistrer la décision d’arbitrage'}).isDisabled());
  await motivation.fill('Brouillon du festival');
  await reference.fill('BROUILLON-FESTIVAL');
  await selectCase(finance,'Recette transmission des lucioles');
  assert.equal(await motivation.inputValue(),'');
  assert.equal(await reference.inputValue(),'');
  await selectCase(finance,'Recette transmission du festival');
  report.checks.push('Un avis commence vide et ne reprend aucune saisie d’un autre dossier.');

  await form.getByRole('radio',{name:'Demande de compléments'}).check();
  const missingDecisionFields = form.getByText('Indiquez les compléments demandés et le motif de votre demande.');
  await missingDecisionFields.waitFor();
  await form.getByLabel('Compléments demandés à la Commission Culture').fill('Revoir le coût du scénario en salle.');
  await motivation.fill('Les frais de régie doivent être confirmés.');
  await missingDecisionFields.waitFor({state:'hidden'});
  assert.equal(await reference.count(),0);
  await form.getByRole('button',{name:'Enregistrer la décision d’arbitrage'}).click();
  await finance.getByRole('region',{name:'Décision financière'}).waitFor();
  assert.equal((await get(finance,'/finance/transmissions/'+original.id)).transmission.status,'complements_requis');

  await show(culture,dossier('qa-festival'));
  await culture.getByText('Revoir le coût du scénario en salle.',{exact:false}).first().waitFor();
  await shot(culture,'1920-culture-complements');
  await culture.getByRole('button',{name:'Réviser le budget',exact:true}).click();
  const budget = culture.getByRole('dialog',{name:'Réviser le budget',exact:true});
  const firstVariant = budget.getByRole('group',{name:'Première variante'});
  assert.equal(await firstVariant.getByLabel('Dépenses prévues (€)').inputValue(),'1925');
  await firstVariant.getByLabel('Dépenses prévues (€)').fill('2050.50');
  await shot(culture,'1920-culture-revision');
  await budget.getByRole('button',{name:'Enregistrer le brouillon'}).click();
  await budget.waitFor({state:'hidden'});
  const revised = await send('qa-festival','Budget corrigé après vérification de la régie',true);
  assert.equal(revised.version,2);
  assert.notEqual(revised.id,original.id);
  assert.equal(revised.budget_snapshot.variants[0].amount_cents,205050);
  const firstAfter = (await get(finance,'/finance/transmissions/'+original.id)).transmission;
  assert.equal(firstAfter.budget_snapshot.variants[0].amount_cents,192500);
  assert.equal(firstAfter.status,'complements_requis');
  report.checks.push('Culture révise puis retransmet le même dossier avec une nouvelle version. L’instantané initial reste consultable.');

  await finance.getByRole('button',{name:'Actualiser',exact:true}).click();
  await selectCase(finance,'Budget corrigé après vérification de la régie');
  assert.equal(await motivation.inputValue(),'');
  await form.getByRole('radio',{name:'Avis Favorable',exact:true}).check();
  await reference.fill('DEL-RECETTE-01');
  await motivation.fill('Révision vérifiée et avis favorable en séance.');
  await form.getByRole('button',{name:'Enregistrer la décision d’arbitrage'}).click();
  await finance.getByText('Arbitrage officiel rendu',{exact:true}).waitFor();
  await shot(finance,'390-finances-avis-rendu');

  await culture.getByRole('button',{name:'Actualiser',exact:true}).click();
  await culture.getByText('Arbitrage rendu',{exact:true}).waitFor();
  await culture.getByText('DEL-RECETTE-01',{exact:false}).first().waitFor();
  await shot(culture,'1920-culture-avis-rendu');
  const receipt = culture.locator('.transmission-card');
  assert.equal(await receipt.getByText('Circuit Finances · Montdes-Aulnes',{exact:true}).count(),1,
    'Le circuit affiche la collectivité active.');
  assert.equal(await receipt.getByText(/Décidé par Nora Barvel le/).count(),1,
    'La décision mentionne la personne si son nom est dans l’annuaire autorisé.');
  assert.equal(await receipt.getByText(/oidc:/).count(),0);
  await culture.route('**/api/v1/organization/members', route => route.fulfill({json:{items:[]}}));
  await culture.reload();
  await receipt.getByText(/Décidé par la Commission Finances le/).waitFor();
  assert.equal(await receipt.getByText(/oidc:/).count(),0,
    'La décision revient au service lorsque le nom de la personne n’est plus disponible.');
  await shot(culture,'1920-culture-avis-service');
  report.checks.push('L’avis final motivé et sa référence apparaissent dans le dossier Culture après actualisation.');
  assert.deepEqual(report.pageErrors,[]);
  report.ok=true;
} catch(error) {
  report.error=error.message;
  for (const {page, role} of pages) {
    await page.screenshot({path:join(output,'echec-'+role+'.png')});
    report[role] = (await page.getByRole('heading').allTextContents()).join(' · ');
  }
  throw error;
} finally {
  await writeFile(join(output,'resultats.json'),JSON.stringify(report,null,2));
  await browser.close();
}
console.log('Circuit réel Culture → Finances → compléments → avis final vérifié sur SQLite locale.');
