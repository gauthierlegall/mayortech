const draftKey = 'mandat:circuit-draft:v1';
export const circuitStepLimit = 30;
export const circuitEnd = '@end';

export function emptyCircuit() {
  return {name: '', steps: []};
}

function cleanStep(step) {
  if (!step || typeof step.id !== 'string' || !/^[\w-]{1,80}$/.test(step.id)
    || typeof step.label !== 'string' || typeof step.role !== 'string' || typeof step.question !== 'string') return null;
  if (step.nextId !== undefined && !validTarget(step.nextId)) return null;
  if (step.decision !== undefined && (!step.decision || !validTarget(step.decision.approveTo)
    || !validTarget(step.decision.returnTo))) return null;
  return {
    id: step.id,
    label: step.label.slice(0, 120),
    role: step.role.slice(0, 100),
    question: step.question.slice(0, 160),
    required: step.required === true,
    ...(step.nextId !== undefined && {nextId: step.nextId}),
    ...(step.decision && {decision: {approveTo: step.decision.approveTo, returnTo: step.decision.returnTo}}),
  };
}

function validTarget(target) {
  return typeof target === 'string' && (target === circuitEnd || /^[\w-]{1,80}$/.test(target));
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
  return circuitDraftIssues(draft).length === 0;
}

function targetIndex(steps, index, target) {
  if (target === undefined) return index + 1;
  if (target === circuitEnd) return steps.length;
  return steps.findIndex(step => step.id === target);
}

export function circuitDraftIssues(draft) {
  const issues = [];
  if (!draft.name.trim()) issues.push('Indiquez le nom du circuit.');
  if (!draft.steps.length) return [...issues, 'Ajoutez au moins une étape.'];
  if (draft.steps.some(step => !step.label.trim() || !step.role.trim())) {
    issues.push('Renseignez l’intitulé et la fonction responsable de chaque étape.');
  }
  const reachable = new Set([0]);
  let brokenRoute = false;
  draft.steps.forEach((step, index) => {
    const name = step.label.trim() || `Étape ${index + 1}`;
    const routes = step.decision ? [ ['Après validation', step.decision.approveTo], ['Après retour', step.decision.returnTo] ]
      : [['Suite', step.nextId]];
    for (const [label, target] of routes) {
      const next = step.decision && !validTarget(target) ? -1 : targetIndex(draft.steps, index, target);
      if (next <= index) {
        issues.push(`${name} · ${label}. Choisissez une destination après cette étape ou la fin du circuit.`);
        brokenRoute = true;
      } else if (reachable.has(index)) {
        reachable.add(next);
      }
    }
  });
  if (!brokenRoute) {
    draft.steps.forEach((step, index) => {
      if (!reachable.has(index)) issues.push(`${step.label.trim() || `Étape ${index + 1}`} est inaccessible depuis le début du circuit.`);
    });
  }
  return issues;
}

export function advanceCircuit(draft, index, answer, decision) {
  const step = draft.steps[index];
  if (!step) return {ok: false, error: 'Cette étape est introuvable.'};
  if (step.decision && decision !== 'approve' && decision !== 'return') {
    return {ok: false, error: 'Choisissez l’issue de cette étape.'};
  }
  const hasDecision = Boolean(step.decision);
  const result = step.question.trim() || (hasDecision && decision === 'return') ? answer.trim().slice(0, 1000) : '';
  if (hasDecision && decision === 'return' && !result) return {ok: false, error: 'Indiquez le motif du retour.'};
  if (step.required && step.question.trim() && !result) return {ok: false, error: 'Renseignez le champ pour terminer cette étape.'};
  const target = step.decision ? (decision === 'approve' ? step.decision.approveTo : step.decision.returnTo) : step.nextId;
  const next = hasDecision && !validTarget(target) ? -1 : targetIndex(draft.steps, index, target);
  if (next <= index) return {ok: false, error: 'La destination doit être une étape suivante ou la fin du circuit.'};
  return {ok: true, next, answer: result, ...(hasDecision && {decision})};
}

function xmlText(value) {
  const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'};
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uD800-\uDFFF\uFFFE\uFFFF]/gu, '')
    .replace(/[&<>"']/g, character => entities[character]);
}

export function buildCircuitBpmn(draft) {
  if (!circuitDraftComplete(draft)) throw Error('Le titre et les étapes sont à compléter.');
  const taskIds = draft.steps.map((_, index) => 'Task_' + (index + 1));
  const nodes = [{id: 'Start_1', width: 36, height: 36}];
  const routes = [];
  const connect = (source, target, label = '', condition = '') =>
    routes.push({id: 'Flow_' + (routes.length + 1), source, target, label, condition});
  const destination = index => taskIds[index] ?? 'End_1';
  connect('Start_1', taskIds[0]);
  const taskElements = [];
  draft.steps.forEach((step, index) => {
    const question = step.question.trim();
    const documentation = 'Fonction : ' + step.role.trim()
      + (question ? '\n' + (step.required ? 'Champ requis : ' : 'Champ : ') + question : '');
    const id = taskIds[index];
    nodes.push({id, width: 124, height: 80});
    taskElements.push('    <bpmn:userTask id="' + id + '" name="' + xmlText(step.label.trim()) + '">'
      + '<bpmn:documentation>' + xmlText(documentation) + '</bpmn:documentation></bpmn:userTask>');
    if (step.decision) {
      const gatewayId = 'Decision_' + (index + 1);
      nodes.push({id: gatewayId, width: 50, height: 50});
      taskElements.push(`    <bpmn:exclusiveGateway id="${gatewayId}" name="Décision"/>`);
      connect(id, gatewayId);
      const variable = `decision_${index + 1}`;
      connect(gatewayId, destination(targetIndex(draft.steps, index, step.decision.approveTo)), 'Validé', `= ${variable} = "approve"`);
      connect(gatewayId, destination(targetIndex(draft.steps, index, step.decision.returnTo)), 'Retourné', `= ${variable} = "return"`);
    } else {
      connect(id, destination(targetIndex(draft.steps, index, step.nextId)));
    }
  });
  nodes.push({id: 'End_1', width: 36, height: 36});
  const flows = routes.map(({id, source, target, label, condition}) => {
    const tag = `    <bpmn:sequenceFlow id="${id}" sourceRef="${source}" targetRef="${target}"`;
    if (!condition) return tag + '/>';
    return `${tag} name="${label}"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">${xmlText(condition)}</bpmn:conditionExpression></bpmn:sequenceFlow>`;
  });
  const positions = new Map(nodes.map((node, index) => [node.id, {index, x: 72 + index * 172, ...node}]));
  const shapes = [...positions.values()].map(({id, x, width, height}) =>
    `      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"><dc:Bounds x="${x}" y="${140 - height / 2}" width="${width}" height="${height}"/></bpmndi:BPMNShape>`);
  const point = (x, y) => `<di:waypoint x="${x}" y="${y}"/>`;
  const diagramFlows = routes.map(({id, source, target, label}, index) => {
    const from = positions.get(source), to = positions.get(target);
    const startX = from.x + from.width;
    let bends = '';
    if (to.index > from.index + 1 || label === 'Retourné') {
      const lane = label === 'Retourné' ? 210 + index % 4 * 13 : 72 - index % 4 * 13;
      bends = point(startX + 16, 140) + point(startX + 16, lane) + point(to.x - 16, lane) + point(to.x - 16, 140);
    }
    return `      <bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">${point(startX, 140)}${bends}${point(to.x, 140)}</bpmndi:BPMNEdge>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="Definitions_Mandat" targetNamespace="https://mandat-ia.com/bpmn">',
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
