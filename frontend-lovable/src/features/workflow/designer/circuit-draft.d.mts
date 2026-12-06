export interface CircuitStep {
  id: string;
  label: string;
  role: string;
  question: string;
  required: boolean;
  decision?: {approveTo: string; returnTo: string};
  nextId?: string;
}

export interface CircuitDraft {
  name: string;
  steps: CircuitStep[];
}

export const circuitStepLimit: number;
export const circuitEnd: '@end';
export type CircuitDecision = 'approve' | 'return';
export function emptyCircuit(): CircuitDraft;
export function readCircuitDraft(storage: Pick<Storage, 'getItem'>): CircuitDraft;
export function writeCircuitDraft(storage: Pick<Storage, 'setItem'>, draft: CircuitDraft): boolean;
export function reorderCircuitStep(draft: CircuitDraft, id: string, distance: number): CircuitDraft;
export function circuitDraftComplete(draft: CircuitDraft): boolean;
export function circuitDraftIssues(draft: CircuitDraft): string[];
export function advanceCircuit(draft: CircuitDraft, index: number, answer: string, decision?: CircuitDecision):
  {ok: true; next: number; answer: string; decision?: CircuitDecision} | {ok: false; error: string};
export function buildCircuitBpmn(draft: CircuitDraft): string;
