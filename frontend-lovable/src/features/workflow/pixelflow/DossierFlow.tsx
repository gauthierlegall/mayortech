import { useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { ArrowRight } from 'lucide-react';

import type { ValidationDossier, ValidationStep } from '../validation/validationData';
import { BpmnDrawer } from './BpmnDrawer';
import { BpmnLivingEdge } from './BpmnLivingEdge';

const stepStatuses = {
  completed: { label: 'Terminée', style: 'bg-[#F4F9F5] text-[#1E5A3B]' },
  active: { label: 'En cours', style: 'bg-[#EAF0FF] text-[#16379E]' },
  upcoming: { label: 'À venir', style: 'bg-[#F4F1EA] text-[#4D4942]' },
  rejected: { label: 'Refusée', style: 'bg-[#FDF5F4] text-[#A62A22]' },
  returned: { label: 'Renvoyée', style: 'bg-[#FAF6EE] text-[#945A14]' },
} satisfies Record<ValidationStep['status'], { label: string; style: string }>;

const dossierStatuses = {
  pending: 'Acte non signé',
  signed: 'Visa simulé',
  rejected: 'Dossier refusé',
  returned: 'Renvoyé pour correction',
} satisfies Record<ValidationDossier['status'], string>;

type StepCardProps = {
  step: ValidationStep;
  number: number;
  onInspect: (id: string) => void;
};

function StepCard({ step, number, onInspect }: StepCardProps) {
  const status = stepStatuses[step.status];
  return <button
    type="button"
    onClick={() => onInspect(step.id)}
    className={`w-full rounded-[4px] border bg-[#FCFBF8] px-4 py-3.5 text-left shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16379E] ${step.status === 'active' ? 'border-[#16379E]' : 'border-[#DDD7CB] hover:border-[#928A7B]'}`}
  >
    <span className="flex items-center justify-between gap-2 text-xs">
      <span className="font-medium text-[#4D4942]">Étape {number}</span>
      <span className={`rounded px-2 py-0.5 font-medium ${status.style}`}>{status.label}</span>
    </span>
    <span role="heading" aria-level={3} className="mt-2 block text-sm font-semibold text-[#171614]">{step.label}</span>
    <span className="mt-1 block text-xs text-[#706B62]">{step.actor}</span>
  </button>;
}

type DossierStepNode = Node<StepCardProps, 'dossierStep'>;

function DossierStep({ data }: NodeProps<DossierStepNode>) {
  return <div className="w-64">
    <Handle type="target" position={Position.Left} isConnectable={false} className="!invisible" />
    <StepCard {...data} />
    <Handle type="source" position={Position.Right} isConnectable={false} className="!invisible" />
  </div>;
}

const nodeTypes = { dossierStep: DossierStep };
const edgeTypes = { dossierLink: BpmnLivingEdge };

function DossierGraph({ dossier, onInspect }: { dossier: ValidationDossier; onInspect: (id: string) => void }) {
  const nodes: DossierStepNode[] = dossier.steps.map((step, index) => ({
    id: step.id,
    type: 'dossierStep',
    position: { x: index * 312, y: 0 },
    data: { step, number: index + 1, onInspect },
  }));
  const edges: Edge[] = dossier.steps.slice(1).map((step, index) => {
    const previous = dossier.steps[index];
    return {
      id: `${previous.id}-${step.id}`,
      source: previous.id,
      target: step.id,
      type: 'dossierLink',
      data: {
        isActive: previous.status === 'completed' && step.status === 'active',
        isCompleted: previous.status === 'completed' && step.status === 'completed',
      },
    };
  });
  return <div className="hidden h-[290px] overflow-hidden rounded-[4px] border border-[#DDD7CB] md:block">
    <ReactFlowProvider>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        minZoom={0.25}
        maxZoom={1.5}
        fitView
        fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
        proOptions={{ hideAttribution: true }}
        aria-label="Étapes du circuit du dossier"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#DDD7CB" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </ReactFlowProvider>
  </div>;
}

export function DossierFlow({
  dossier,
  onOpenDossier,
}: {
  dossier: ValidationDossier;
  onOpenDossier: () => void;
}) {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const inspected = dossier.steps.find(step => step.id === inspectedId);
  return <section className="p-4 sm:p-6" aria-labelledby="dossier-flow-title">
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="dossier-flow-title" className="text-lg font-semibold">{dossier.title}</h2>
        <p className="mt-1 text-xs text-[#706B62]">{dossier.id} · {dossier.circuitLabel}</p>
      </div>
      <span className="rounded border border-[#DDD7CB] px-2.5 py-1 text-xs font-medium text-[#4D4942]">
        {dossierStatuses[dossier.status]}
      </span>
    </header>
    {dossier.steps.length ? <>
      <DossierGraph dossier={dossier} onInspect={setInspectedId} />
      <ol className="space-y-2 md:hidden" aria-label="Étapes du circuit du dossier">
        {dossier.steps.map((step, index) => <li key={step.id} aria-current={step.status === 'active' ? 'step' : undefined}>
          <StepCard step={step} number={index + 1} onInspect={setInspectedId} />
        </li>)}
      </ol>
    </> : <p className="text-sm text-[#706B62]">Ce dossier ne contient aucune étape.</p>}
    <button type="button" className="mt-4 flex items-center gap-2 text-sm font-medium text-[#16379E] md:hidden" onClick={onOpenDossier}>
      Consulter le dossier <ArrowRight size={15} aria-hidden="true" />
    </button>
    <BpmnDrawer
      details={inspected ? {
        id: inspected.id,
        title: inspected.label,
        actor: `${inspected.actor} · ${inspected.role}`,
        sla: stepStatuses[inspected.status].label,
        description: inspected.comment || 'Aucune observation pour cette étape.',
        piecesCerfa: [],
        articlesPlu: [],
        sha256: inspected.sha256,
        status: inspected.status === 'completed' ? 'valid' : inspected.status === 'rejected' ? 'rejected' : 'pending',
        source: 'dossier',
      } : null}
      onClose={() => setInspectedId(null)}
      onOpenDecision={onOpenDossier}
    />
  </section>;
}
