import assert from 'node:assert/strict';
import test from 'node:test';
import {enrollmentReadiness, latestEnrollment, orderStructure, prepareCorrection, publicSourceHref} from './municipal-enrollment-model.ts';

const item = (id, fields = {}) => ({
  id, group:'structure', label:id, detail:'', source_ids:[], decision:'confirmed', ...fields,
});

test('requires a confirmed structure and blocks publication until pending items and dependencies are resolved', () => {
  const direction = item('Direction');
  const circuit = item('Circuit', {group:'workflows', dependencies:['Direction']});
  assert.equal(enrollmentReadiness([circuit]).canPublish, false);
  assert.equal(enrollmentReadiness([direction, {...circuit, decision:'pending'}]).pending, 1);
  assert.equal(enrollmentReadiness([{...direction, decision:'deferred'}, circuit]).canPublish, false);
  assert.equal(enrollmentReadiness([direction, {...circuit, dependencies:['Absent']}]).canPublish, false);
  assert.equal(enrollmentReadiness([direction, {...circuit, decision:'excluded'}]).canPublish, true);
  assert.equal(enrollmentReadiness([direction, circuit]).canPublish, true);
});

test('shows parents before children, independent proposals and malformed cycles without dropping a row', () => {
  const rows = orderStructure([
    item('Voirie', {parent_id:'DGS'}), item('DGS'), item('Projet', {parent_id:'Absent'}),
    item('A', {parent_id:'B'}), item('B', {parent_id:'A'}),
  ]);
  assert.deepEqual(rows.map(({item, depth}) => [item.id, depth]), [
    ['DGS', 0], ['Voirie', 1], ['Projet', 0], ['A', 0], ['B', 1],
  ]);
});

test('a late research response cannot replace a more recent conversation revision', () => {
  assert.deepEqual(latestEnrollment({revision:7}, {revision:6}), {revision:7});
  assert.deepEqual(latestEnrollment({revision:7}, {revision:8}), {revision:8});
});

test('a concurrent correction preserves changed fields and requires review of overlapping edits', () => {
  const original = {label:'Voirie', detail:'Ancienne précision', parent_id:'dgs'};
  const renamedElsewhere = {...original, label:'Voirie et déplacements'};
  const newDetail = {...original, detail:'Revu en commission'};
  assert.deepEqual(prepareCorrection(original, newDetail, renamedElsewhere), {detail:'Revu en commission'});
  const competingRename = {...original, label:'Service de la voirie'};
  assert.equal(prepareCorrection(original, competingRename, renamedElsewhere), null);
});

test('links sources with an absolute HTTPS URL and no embedded credentials', () => {
  assert.equal(publicSourceHref('https://www.service-public.gouv.fr/annuaire'), 'https://www.service-public.gouv.fr/annuaire');
  for (const value of ['javascript:alert(1)', '//internal', 'http://example.fr', 'https://user@example.fr']) {
    assert.equal(publicSourceHref(value), null);
  }
});
