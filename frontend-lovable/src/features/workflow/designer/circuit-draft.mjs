const draftKey = 'mandat:circuit-draft:v1';
export const circuitStepLimit = 30;

export function emptyCircuit() {
  return {name: '', steps: []};
}

function cleanStep(step) {
  if (!step || typeof step.id !== 'string' || !/^[\w-]{1,80}$/.test(step.id)
    || typeof step.label !== 'string' || typeof step.role !== 'string' || typeof step.question !== 'string') return null;
  return {
    id: step.id,
    label: step.label.slice(0, 120),
    role: step.role.slice(0, 100),
    question: step.question.slice(0, 160),
    required: step.required === true,
  };
}

export function readCircuitDraft(storage) {
  try {
    const raw = storage.getItem(draftKey);
    if (!raw || raw.length > 30_000) return emptyCircuit();
    const value = JSON.parse(raw);
    if (typeof value?.name !== 'string' || !Array.isArray(value.steps) || value.steps.length > circuitStepLimit) return emptyCircuit();
    const steps = value.steps.map(cleanStep);
    if (steps.some(step => !step) || new Set(steps.map(step => step.id)).size !== steps.length) return emptyCircuit();
    return {name: value.name.slice(0, 100), steps};
  } catch {
    return emptyCircuit();
  }
}

export function writeCircuitDraft(storage, draft) {
  try {
    storage.setItem(draftKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function reorderCircuitStep(draft, id, distance) {
  const index = draft.steps.findIndex(step => step.id === id);
  const target = index + distance;
  if (index < 0 || Math.abs(distance) !== 1 || target < 0 || target >= draft.steps.length) return draft;
  const steps = [...draft.steps];
  [steps[index], steps[target]] = [steps[target], steps[index]];
  return {...draft, steps};
}

export function circuitDraftComplete(draft) {
  return !!draft.name.trim() && draft.steps.length > 0
    && draft.steps.every(step => step.label.trim() && step.role.trim());
}

export function advanceCircuit(draft, index, answer) {
  const step = draft.steps[index];
  if (!step) return {ok: false, error: 'Cette étape est introuvable.'};
  const result = step.question.trim() ? answer.trim().slice(0, 1000) : '';
  if (step.required && step.question.trim() && !result) return {ok: false, error: 'Renseignez le champ pour terminer cette étape.'};
  return {ok: true, next: index + 1, answer: result};
}

function xmlText(value) {
  const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'};
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uD800-\uDFFF\uFFFE\uFFFF]/gu, '')
    .replace(/[&<>"']/g, character => entities[character]);
}

export function buildCircuitBpmn(draft) {
  if (!circuitDraftComplete(draft)) throw Error('Le titre et les étapes sont à compléter.');
  const taskIds = draft.steps.map((_, index) => 'Task_' + (index + 1));
  const nodeIds = ['Start_1', ...taskIds, 'End_1'];
  const flowIds = nodeIds.slice(1).map((_, index) => 'Flow_' + (index + 1));
  const taskElements = draft.steps.map((step, index) => {
    const question = step.question.trim();
    const documentation = 'Fonction : ' + step.role.trim()
      + (question ? '\n' + (step.required ? 'Champ requis : ' : 'Champ : ') + question : '');
    return '    <bpmn:userTask id="' + taskIds[index] + '" name="' + xmlText(step.label.trim()) + '">'
      + '<bpmn:documentation>' + xmlText(documentation) + '</bpmn:documentation></bpmn:userTask>';
  });
  const flows = flowIds.map((id, index) => '    <bpmn:sequenceFlow id="' + id + '" sourceRef="'
    + nodeIds[index] + '" targetRef="' + nodeIds[index + 1] + '"/>');
  const nodes = nodeIds.map((id, index) => ({
    id, x: 72 + index * 172, width: id.startsWith('Task_') ? 124 : 36, height: id.startsWith('Task_') ? 80 : 36,
  }));
  const shapes = nodes.map(({id, x, width, height}) => '      <bpmndi:BPMNShape id="' + id + '_di" bpmnElement="' + id + '">'
    + '<dc:Bounds x="' + x + '" y="' + (120 - height / 2) + '" width="' + width + '" height="' + height + '"/></bpmndi:BPMNShape>');
  const diagramFlows = flowIds.map((id, index) => '      <bpmndi:BPMNEdge id="' + id + '_di" bpmnElement="' + id + '">'
    + '<di:waypoint x="' + (nodes[index].x + nodes[index].width) + '" y="120"/>'
    + '<di:waypoint x="' + nodes[index + 1].x + '" y="120"/></bpmndi:BPMNEdge>');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_Mandat" targetNamespace="https://mandat-ia.com/bpmn">',
    '  <bpmn:process id="Process_Mandat" name="' + xmlText(draft.name.trim()) + '" isExecutable="false">',
    '    <bpmn:startEvent id="Start_1" name="Début"/>',
    ...taskElements,
    '    <bpmn:endEvent id="End_1" name="Fin"/>',
    ...flows,
    '  </bpmn:process>',
    '  <bpmndi:BPMNDiagram id="Diagram_Mandat">',
    '    <bpmndi:BPMNPlane id="Plane_Mandat" bpmnElement="Process_Mandat">',
    ...shapes,
    ...diagramFlows,
    '    </bpmndi:BPMNPlane>',
    '  </bpmndi:BPMNDiagram>',
    '</bpmn:definitions>',
  ].join('\n') + '\n';
}
