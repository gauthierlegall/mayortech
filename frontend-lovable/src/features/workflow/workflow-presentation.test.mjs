import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canDraftPublicWorkflow,workflowPresentation} from './workflow-presentation.mjs';

const simulation = {signature_simulation: true};

test('protected or unresolved sessions cannot render or change fictional workflows', () => {
  assert.equal(workflowPresentation(null, simulation), 'unavailable');
  assert.equal(workflowPresentation({auth_required: true, demo: true}, simulation), 'unavailable');
  assert.equal(workflowPresentation({auth_required: false, demo: false}, simulation), 'unavailable');
});

test('public demo stays in consultation even if a simulation flag is present', () => {
  assert.equal(workflowPresentation({auth_required: false, demo: true, public_demo: true}, simulation), 'consultation');
});

test('only local fixture sessions with server permission can start a simulation', () => {
  const session = {auth_required: false, demo: true, public_demo: false};
  assert.equal(workflowPresentation(session, {}), 'consultation');
  assert.equal(workflowPresentation(session, simulation), 'simulation');
});

test('only the fictional Mandat DGS can access the public browser draft', () => {
  const demo = {authenticated: true, auth_required: false, demo: true, public_demo: true, actor: {tenant_id:'public-demo-mandat-ia'}};
  assert.equal(canDraftPublicWorkflow(demo,'all'),true);
  assert.equal(canDraftPublicWorkflow(demo,'elu-maire'),false);
  assert.equal(canDraftPublicWorkflow(demo,'commission-3'),false);
  assert.equal(canDraftPublicWorkflow({...demo,auth_required:true},'all'),false);
  assert.equal(canDraftPublicWorkflow({...demo,actor:{tenant_id:'another-tenant'}},'all'),false);
});
