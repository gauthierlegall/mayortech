import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectViewIds} from './project-views.mjs';

const enabled = () => true;
const publicCommon = ['notes', 'actions', 'documents', 'mail'];

test('a construction project exposes the construction tabs to its commission and general management', () => {
  const project = {commission_id:'commission-3', specialization:'travaux'};
  const works = ['notes', 'actions', 'planning', 'terrain', 'documents', 'mail'];
  assert.deepEqual(projectViewIds(project, 'all', enabled), works);
  assert.deepEqual(projectViewIds(project, 'commission-3', enabled), works);
  assert.deepEqual(projectViewIds(project, 'elu-maire', enabled), works);
  assert.deepEqual(projectViewIds(project, 'commission-1', enabled), publicCommon);
  assert.deepEqual(projectViewIds(project, 'commission-3', () => false), publicCommon);
});

test('legacy works projects still expose planning without exposing unrelated specialist tabs', () => {
  const works = ['notes', 'actions', 'planning', 'terrain', 'documents', 'mail'];
  assert.deepEqual(projectViewIds({commission_id:'commission-3'}, 'commission-3', enabled), works);
  assert.deepEqual(projectViewIds({specialization:'travaux'}, 'elu-maire', enabled), works);
  assert.deepEqual(projectViewIds({commission_id:'commission-2'}, 'elu-maire', enabled), publicCommon);
  assert.deepEqual(projectViewIds({commission_id:'commission-3', specialization:'urbanisme'}, 'elu-maire', enabled), publicCommon);
});

test('project specialization only exposes the matching panel', () => {
  const urbanism = projectViewIds({commission_id:'commission-3', specialization:'urbanisme'}, 'commission-3', enabled);
  assert.deepEqual(urbanism.filter(id => !publicCommon.includes(id)), ['urbanisme']);
  const social = projectViewIds({commission_id:'commission-2', specialization:'action_sociale'}, 'commission-2', enabled);
  assert.deepEqual(social.filter(id => !publicCommon.includes(id)), ['social']);
  const culture = projectViewIds({commission_id:'commission-4', specialization:'culture'}, 'commission-4', enabled);
  assert.deepEqual(culture.filter(id => !publicCommon.includes(id)), ['culture']);
  assert.deepEqual(projectViewIds({commission_id:'commission-4', specialization:'culture'}, 'commission-4', () => false), publicCommon);
});
