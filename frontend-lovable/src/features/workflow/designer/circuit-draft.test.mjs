import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advanceCircuit, buildCircuitBpmn, circuitDraftComplete, emptyCircuit, readCircuitDraft, reorderCircuitStep, writeCircuitDraft} from './circuit-draft.mjs';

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
