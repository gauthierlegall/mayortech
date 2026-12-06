import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advanceCircuit, buildCircuitBpmn, circuitDraftComplete, circuitDraftIssues, circuitEnd, emptyCircuit, readCircuitDraft, reorderCircuitStep, writeCircuitDraft} from './circuit-draft.mjs';

const sample = {
  name: 'Autoriser > voirie',
  steps: [
    {id: 'accueil', label: 'Dépôt "court"', role: 'Accueil & voirie', question: 'Référence <publique>', required: true},
    {id: 'instruction', label: 'Instruction', role: 'Service technique', question: '', required: false},
  ],
};

test('remembers a draft only through the given tab storage and ignores damaged data', () => {
  const values = new Map();
  const tab = {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
  assert.deepEqual(readCircuitDraft(tab), emptyCircuit());
  assert.equal(writeCircuitDraft(tab, sample), true);
  assert.deepEqual(readCircuitDraft(tab), sample);
  assert.deepEqual(readCircuitDraft({getItem: () => '{"name":"","steps":[null]}'}), emptyCircuit());
  assert.equal(writeCircuitDraft({setItem: () => {throw Error();}}, sample), false);
});

test('moves a chosen stage one position while preserving the other stages', () => {
  const reordered = reorderCircuitStep(sample, 'instruction', -1);
  assert.deepEqual(reordered.steps.map(step => step.id), ['instruction', 'accueil']);
  assert.equal(reorderCircuitStep(sample, 'accueil', -1), sample);
  assert.equal(reorderCircuitStep(sample, 'unknown', 1), sample);
});

test('requires a circuit name and a responsible function for each stage', () => {
  assert.equal(circuitDraftComplete(sample), true);
  assert.equal(circuitDraftComplete(emptyCircuit()), false);
  assert.equal(circuitDraftComplete({...sample, steps: [{...sample.steps[0], role: '  '}]}), false);
});

test('simulates required answers and reaches the end in the saved order', () => {
  assert.equal(advanceCircuit(sample, 0, '   ').ok, false);
  assert.deepEqual(advanceCircuit(sample, 0, 'REF-7'), {ok: true, next: 1, answer: 'REF-7'});
  assert.deepEqual(advanceCircuit(sample, 1, ''), {ok: true, next: 2, answer: ''});
});

test('exports BPMN with escaped text, start/end, human tasks, and diagram geometry', () => {
  const xml = buildCircuitBpmn(sample);
  assert.match(xml, /<bpmn:process id="Process_Mandat" name="Autoriser &gt; voirie" isExecutable="false">/);
  assert.match(xml, /name="Dépôt &quot;court&quot;"/);
  assert.match(xml, /Fonction : Accueil &amp; voirie/);
  assert.match(xml, /Référence &lt;publique&gt;/);
  assert.match(xml, /sourceRef="Start_1" targetRef="Task_1"/);
  assert.match(xml, /sourceRef="Task_2" targetRef="End_1"/);
  assert.match(xml, /<bpmndi:BPMNPlane[^>]+bpmnElement="Process_Mandat"/);
  assert.throws(() => buildCircuitBpmn(emptyCircuit()), /compléter/i);
});

const decisionDraft = {
  name: 'Contrôler une demande de voirie',
  steps: [
    {...sample.steps[0], required: false, question: '', decision: {approveTo: 'instruction', returnTo: 'complement'}},
    {...sample.steps[1], nextId: '@end'},
    {id: 'complement', label: 'Demander un complément', role: 'Accueil', question: '', required: false},
  ],
};

test('preserves both routes and explicit exits on reload', () => {
  const tab = {getItem: () => JSON.stringify(decisionDraft)};
  assert.equal(circuitEnd, '@end');
  assert.deepEqual(readCircuitDraft(tab), decisionDraft);
  assert.deepEqual(circuitDraftIssues(decisionDraft), []);
});

test('follows exactly the selected route and requires a reason on return', () => {
  assert.equal(advanceCircuit(decisionDraft, 0, '').ok, false);
  assert.equal(advanceCircuit(decisionDraft, 0, '  ', 'return').ok, false);
  assert.deepEqual(advanceCircuit(decisionDraft, 0, '', 'approve'), {ok: true, next: 1, answer: '', decision: 'approve'});
  assert.deepEqual(advanceCircuit(decisionDraft, 0, 'Plan manquant', 'return'), {ok: true, next: 2, answer: 'Plan manquant', decision: 'return'});
  assert.equal(advanceCircuit(decisionDraft, 1, '').next, 3);
  assert.equal(advanceCircuit(decisionDraft, 2, '').next, 3);
});

test('rejects removed or backward destinations and detects unreachable tasks', () => {
  const removed = {...decisionDraft, steps: decisionDraft.steps.slice(0, 2)};
  assert.equal(circuitDraftComplete(removed), false);
  assert.match(circuitDraftIssues(removed).join(' '), /retour.*destination/i);
  assert.equal(advanceCircuit(removed, 0, 'Motif valide', 'return').ok, false);
  const reordered = reorderCircuitStep(decisionDraft, 'instruction', -1);
  assert.match(circuitDraftIssues(reordered).join(' '), /postérieure|après/i);
  const unreachable = {...sample, steps: [{...sample.steps[0], nextId: '@end'}, sample.steps[1]]};
  assert.match(circuitDraftIssues(unreachable).join(' '), /inaccessible/i);
});

test('exports an exclusive gateway and keeps the two paths distinct', () => {
  const bpmn = buildCircuitBpmn(decisionDraft);
  assert.match(bpmn, /exclusiveGateway id="Decision_1"/);
  assert.match(bpmn, /sourceRef="Task_1" targetRef="Decision_1"/);
  assert.match(bpmn, /sourceRef="Decision_1" targetRef="Task_2" name="Validé"/);
  assert.match(bpmn, /sourceRef="Decision_1" targetRef="Task_3" name="Retourné"/);
  assert.match(bpmn, /decision_1 = &quot;approve&quot;/);
  assert.match(bpmn, /decision_1 = &quot;return&quot;/);
  assert.match(bpmn, /sourceRef="Task_2" targetRef="End_1"/);
  assert.doesNotMatch(bpmn, /sourceRef="Task_2" targetRef="Task_3"/);
  assert.match(bpmn, /bpmnElement="Decision_1"/);
});
