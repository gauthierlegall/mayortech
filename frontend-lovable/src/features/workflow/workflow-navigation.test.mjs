import assert from 'node:assert/strict';
import {test} from 'node:test';
import {workflowNavigationHref, workflowSection, workflowSections} from './workflow-navigation.mjs';

test('circuit navigation recognizes each canonical URL and the old tracking route', () => {
  assert.deepEqual(workflowSections.map(({id, path}) => [id, workflowSection(path)]), [
    ['validation', 'validation'], ['suivi', 'suivi'], ['concepteur', 'concepteur'],
  ]);
  assert.equal(workflowSection('/suivi'), 'suivi');
  assert.equal(workflowSection('/workflows/suivi', '?tab=concepteur'), 'suivi');
});

test('the original circuit routes preserve legacy section search links', () => {
  assert.equal(workflowSection('/workflows', '?dossier=PC-2026-042&tab=concepteur'), 'concepteur');
  assert.equal(workflowSection('/processus', '?tab=suivi'), 'suivi');
  assert.equal(workflowSection('/processus', '?tab=unknown'), 'validation');
});

test('related paths outside the circuit section do not light up its navigation', () => {
  assert.equal(workflowSection('/suivi-public/token'), null);
  assert.equal(workflowSection('/planning', '?tab=suivi'), null);
});

test('validation and tracking links preserve the dossier across sections', () => {
  const search = '?dossier=ARR-2026-019&lecture=comparatif';
  assert.equal(workflowNavigationHref('/workflows', search), '#/workflows?dossier=ARR-2026-019');
  assert.equal(workflowNavigationHref('/workflows/suivi', search), '#/workflows/suivi?dossier=ARR-2026-019');
  assert.equal(workflowNavigationHref('/concepteur', search), '#/concepteur');
  assert.equal(workflowNavigationHref('/workflows', '?tab=suivi'), '#/workflows');
});
