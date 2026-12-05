import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [origin, output] = process.argv.slice(2);
if (!origin || !output) throw new Error('Usage: node tests/browser/mandat_demo_preferences.mjs ORIGIN OUTPUT');
const url = new URL('/demo.html#/', origin);
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const assertions = [];
const check = (name, condition) => {
  assertions.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
};
try {
  const context = await browser.newContext({
    locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width: 1920, height: 1080 },
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00+01:00'));
  await page.goto(url.href);
  const person = page.getByRole('combobox', { name: 'Personne', exact: true });
  await person.selectOption('commission-3');
  const works = page.getByRole('heading', { name: 'Accueil Travaux', exact: true });
  await works.waitFor();
  await page.reload();
  await works.waitFor();
  check('L’actualisation conserve la personne et la vue Travaux', await person.inputValue() === 'commission-3');
  await page.screenshot({path: output + '/profil-travaux-apres-recharge.png'});

  await page.goto(new URL('/demo.html#/agenda', origin).href);
  const heading = page.getByRole('heading', { name: 'novembre 2026', exact: true });
  await heading.waitFor();
  await page.locator('.fc-event').first().waitFor();
  check('L’agenda ouvre sur la période des rendez-vous fictifs du profil', await page.locator('.fc-event').count() === 2);
  await page.screenshot({path: output + '/agenda-periode-exemple.png'});
  await page.getByRole('button', { name: 'Aujourd’hui', exact: true }).click();
  const december = page.getByRole('heading', { name: 'décembre 2026', exact: true });
  await december.waitFor();
  check('Aujourd’hui revient au vrai mois courant', await december.isVisible());

  const explicit = await context.newPage();
  await explicit.clock.setFixedTime(new Date('2026-12-05T12:00:00+01:00'));
  await explicit.goto(new URL('/demo.html#/agenda?date=2026-10-10', origin).href);
  const october = explicit.getByRole('heading', { name: 'octobre 2026', exact: true });
  await october.waitFor();
  await explicit.waitForLoadState('networkidle');
  check('Un lien avec sa date de référence garde la priorité', await october.isVisible());

  const future = await context.newPage();
  await future.clock.setFixedTime(new Date('2027-09-15T12:00:00+02:00'));
  await future.goto(new URL('/demo.html#/agenda', origin).href);
  const examplesInFuture = future.getByRole('heading', { name: 'novembre 2026', exact: true });
  await examplesInFuture.waitFor();
  await future.locator('.fc-event').first().waitFor();
  check('Les exemples restent atteignables même plusieurs mois plus tard', await future.locator('.fc-event').count() === 2);

  const compact = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await compact.goto(url.href);
  const compactPerson=compact.getByRole('combobox', { name: 'Personne', exact: true });
  await compactPerson.selectOption('commission-3');
  await compact.getByRole('heading', { name: 'Accueil Travaux', exact: true }).waitFor();
  check('Le libellé de la personne est lisible sur mobile', await compactPerson.locator('option:checked').innerText() === 'Travaux · Mila');
  await compact.screenshot({path: output + '/profil-travaux-mobile.png'});
  await compact.close();

  await page.goto(new URL('/demo.html#/parametres?section=modules', origin).href);
  await page.getByRole('heading', { name: /périmètre des modules/i }).waitFor();
  check('Les modules sont consultables sans commandes de modification dans la démo',
    await page.getByRole('button', { name: /^(Activer|Désactiver)( |$)/ }).count() === 0);
  await page.screenshot({path: output + '/modules-consultation.png'});

  await page.evaluate(() => sessionStorage.setItem('travaux:demo-person', 'profil-supprime'));
  await page.goto(url.href);
  await page.reload();
  await page.getByRole('heading', { name: /bonjour Nora/i }).waitFor();
  check('Un profil de démonstration inconnu est ignoré', await person.inputValue() === 'all');
  await context.close();
} finally {
  await browser.close();
  await writeFile(output + '/resultats.json', JSON.stringify(assertions, null, 2));
}
console.log(assertions.length + ' vérifications réussies sur les préférences et l’agenda.');
