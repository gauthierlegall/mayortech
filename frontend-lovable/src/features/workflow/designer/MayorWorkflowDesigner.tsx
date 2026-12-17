import React, { useState, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  useNodesState,
  useEdgesState,
  Node,
  Edge,
  ReactFlowProvider,
  useReactFlow,
  Position
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import {
  SlidersHorizontal,
  GitBranch,
  Play,
  Save,
  CheckCircle2,
  Layers,
  ChevronDown,
  ChevronUp,
  FileCode,
  FormInput,
  Building2,
  HardHat,
  Landmark,
  Stamp,
  ShieldCheck,
  Plus,
  Cpu,
  ArrowUp,
  ArrowDown,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { BpmnTaskNode, BpmnTaskNodeData } from '../pixelflow/BpmnTaskNode';
import { ConnectorTaskNode } from '../pixelflow/ConnectorTaskNode';
import { BpmnGatewayNode, BpmnGatewayNodeData } from '../pixelflow/BpmnGatewayNode';
import { BpmnEndNode, BpmnEndNodeData } from '../pixelflow/BpmnEndNode';
import { BpmnLivingEdge } from '../pixelflow/BpmnLivingEdge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const nodeTypes = {
  bpmnTask: BpmnTaskNode,
  connectorTask: ConnectorTaskNode,
  bpmnGateway: BpmnGatewayNode,
  bpmnEnd: BpmnEndNode,
};

const edgeTypes = {
  bpmnLiving: BpmnLivingEdge,
};

const PRESET_MODELS: Record<string, string> = {
  "Permis de Construire (ADS)": "Instruction Permis de Construire : Guichet ADS Cerfa 13406*12, Complétude & Avis CTM 48h, Visa de légalité DGS 24h, Signature du Maire de Keravel-sur-Rive 48h, et Scellement & Télétransmission @CTES.",
  "Arrêté de Voirie (CTM)": "Arrêté de Voirie : Dépôt Demande Voirie, Complétude & Avis CTM 8j, Visa DGS 48h, Signature du Maire 48h, et Scellement & Télétransmission @CTES.",
  "Marché Public (CAO)": "Marché Public : Dépôt Dossier CAO, Rapport Technique CTM 8j, Visa Finances M57 48h, Visa DGS 24h, Signature du Maire 72h, et Scellement & Télétransmission @CTES.",
  "Aide d'Urgence CCAS": "Aide d'Urgence CCAS : Dépôt Dossier Social Secret L.226-13, Évaluation Médico-Sociale 24h, Visa Vice-Présidente CCAS 24h, Signature Président CCAS (Maire) 24h, et Scellement eIDAS."
};

interface MayorWorkflowDesignerProps {
  onLaunchSimulation?: () => void;
  canEdit?: boolean;
}

function InnerMayorWorkflowDesigner({ onLaunchSimulation, canEdit = false }: MayorWorkflowDesignerProps) {
  const [viewMode, setViewMode] = useState<'list' | 'bpmn'>('list');
  const [promptText, setPromptText] = useState(PRESET_MODELS["Permis de Construire (ADS)"]);
  const [workflowTitle, setWorkflowTitle] = useState("Permis de Construire (ADS)");
  const [workflowCategory, setWorkflowCategory] = useState("urbanisme");
  const [deleteCandidate, setDeleteCandidate] = useState<{ id: string; title: string } | null>(null);

  const { fitView } = useReactFlow();

  // Helper to parse natural text prompt into real nodes and edges
  const parsePromptToNodesAndEdges = (text: string) => {
    const t = text.toLowerCase();
    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];

    let currentX = 60;
    const yCenter = 180;
    const spacing = 320;

    if (t.includes('ccas') || t.includes('urgence') || t.includes('social')) {
      // Modèle CCAS Aide d'urgence
      const steps = [
        { id: 'step_depot', title: 'Dépôt Demande Secours (Secret L.226-13)', actor: 'Agent Accueil Social CCAS', sla: 'SLA < 2h', icon: 'Building2', color: '#16379E', bg: '#eff6ff' },
        { id: 'step_eval', title: 'Évaluation Médico-Sociale', actor: 'Assistante Sociale Référente', sla: 'SLA 24h', icon: 'FileCheck', color: '#0284c7', bg: '#f0f9ff' },
        { id: 'step_vp', title: 'Visa Vice-Présidente CCAS', actor: 'Aline Farel · Adjointe Affaires Sociales', sla: 'SLA 24h', icon: 'Stamp', color: '#7c3aed', bg: '#f5f3ff' },
        { id: 'step_pres', title: 'Signature Président CCAS', actor: 'Camille Rivel · Maire & Président CCAS', sla: 'SLA 24h', icon: 'Stamp', color: '#945A14', bg: '#fefce8' },
        { id: 'step_scellement', title: 'Scellement eIDAS & Notification', actor: 'Coffre-fort CCAS · Parapheur eIDAS', sla: 'SLA Immédiat', icon: 'ShieldCheck', color: '#1E5A3B', bg: '#ecfdf5' },
      ];
      let prevId = '';
      steps.forEach((st, idx) => {
        newNodes.push({
          id: st.id,
          type: 'bpmnTask',
          position: { x: currentX, y: yCenter },
          data: { title: st.title, actor: st.actor, sla: st.sla, iconName: st.icon, iconColor: st.color, bgColor: st.bg, stepNumber: idx + 1 }
        });
        if (prevId) {
          newEdges.push({
            id: `e-${prevId}-${st.id}`,
            source: prevId,
            sourceHandle: 'right',
            target: st.id,
            targetHandle: 'left',
            type: 'bpmnLiving',
            data: { color: 'blue', curveType: 'smoothstep' }
          });
        }
        prevId = st.id;
        currentX += spacing;
      });
      return { nodes: newNodes, edges: newEdges };
    }

    if (t.includes('marché') || t.includes('cao')) {
      // Modèle Marché Public
      const steps = [
        { id: 'step_depot', title: 'Dépôt Dossier Initial CAO', actor: 'Instructeur Marchés Publics', sla: 'SLA < 2h', icon: 'Building2', color: '#16379E', bg: '#eff6ff' },
        { id: 'step_ctm', title: 'Rapport Technique Bâtiments & CTM', actor: 'Émile Varenne · Chef CTM', sla: 'SLA 8j', icon: 'HardHat', color: '#059669', bg: '#ecfdf5' },
        { id: 'step_finances', title: 'Visa Finances M57', actor: 'Rémi RODEL · Finances M57', sla: 'SLA 48h', icon: 'FileCheck', color: '#0284c7', bg: '#f0f9ff' },
        { id: 'step_dgs', title: 'Visa de Légalité DGS', actor: 'Nora Delvaux · DGS', sla: 'SLA 24h', icon: 'Landmark', color: '#d97706', bg: '#fffbeb' },
        { id: 'step_maire', title: 'Signature Acte d’Engagement', actor: 'Camille Rivel · Maire', sla: 'SLA 72h', icon: 'Stamp', color: '#7c3aed', bg: '#f5f3ff' },
        { id: 'step_scellement', title: 'Scellement & Télétransmission @CTES', actor: 'Parapheur eIDAS & Préfecture', sla: 'SLA Immédiat', icon: 'ShieldCheck', color: '#1E5A3B', bg: '#ecfdf5' },
      ];
      let prevId = '';
      steps.forEach((st, idx) => {
        newNodes.push({
          id: st.id,
          type: 'bpmnTask',
          position: { x: currentX, y: yCenter },
          data: { title: st.title, actor: st.actor, sla: st.sla, iconName: st.icon, iconColor: st.color, bgColor: st.bg, stepNumber: idx + 1 }
        });
        if (prevId) {
          newEdges.push({
            id: `e-${prevId}-${st.id}`,
            source: prevId,
            sourceHandle: 'right',
            target: st.id,
            targetHandle: 'left',
            type: 'bpmnLiving',
            data: { color: 'blue', curveType: 'smoothstep' }
          });
        }
        prevId = st.id;
        currentX += spacing;
      });
      return { nodes: newNodes, edges: newEdges };
    }

    if (t.includes('voirie')) {
      // Modèle Voirie CTM
      const steps = [
        { id: 'step_depot', title: 'Dépôt Demande de Voirie', actor: 'Agent Accueil Voirie CTM', sla: 'SLA < 2h', icon: 'Building2', color: '#16379E', bg: '#eff6ff' },
        { id: 'step_ctm', title: 'Complétude & Avis Technique CTM', actor: 'Émile Varenne · Chef CTM', sla: 'SLA 8j', icon: 'HardHat', color: '#059669', bg: '#ecfdf5' },
        { id: 'step_dgs', title: 'Visa de Légalité DGS', actor: 'Nora Delvaux · DGS', sla: 'SLA 48h', icon: 'Landmark', color: '#d97706', bg: '#fffbeb' },
        { id: 'step_maire', title: 'Signature Arrêté Municipal', actor: 'Camille Rivel · Maire', sla: 'SLA 48h', icon: 'Stamp', color: '#7c3aed', bg: '#f5f3ff' },
        { id: 'step_scellement', title: 'Scellement & Télétransmission @CTES', actor: 'Parapheur eIDAS & Préfecture', sla: 'SLA Immédiat', icon: 'ShieldCheck', color: '#1E5A3B', bg: '#ecfdf5' },
      ];
      let prevId = '';
      steps.forEach((st, idx) => {
        newNodes.push({
          id: st.id,
          type: 'bpmnTask',
          position: { x: currentX, y: yCenter },
          data: { title: st.title, actor: st.actor, sla: st.sla, iconName: st.icon, iconColor: st.color, bgColor: st.bg, stepNumber: idx + 1 }
        });
        if (prevId) {
          newEdges.push({
            id: `e-${prevId}-${st.id}`,
            source: prevId,
            sourceHandle: 'right',
            target: st.id,
            targetHandle: 'left',
            type: 'bpmnLiving',
            data: { color: 'blue', curveType: 'smoothstep' }
          });
        }
        prevId = st.id;
        currentX += spacing;
      });
      return { nodes: newNodes, edges: newEdges };
    }

    // Circuit réel officiel : Permis de Construire (ADS)
    // Guichet ADS -> Complétude & Avis CTM -> Visa DGS -> Signature du Maire -> Scellement & @CTES
    const steps = [
      { id: 'step_depot', title: 'Guichet ADS · Dépôt Cerfa 13406*12', actor: 'Guichetier ADS · Pôle Urbanisme', sla: 'SLA < 2h', icon: 'Building2', color: '#16379E', bg: '#eff6ff' },
      { id: 'step_ctm', title: 'Complétude & Avis Technique CTM', actor: 'Instructeur ADS & Émile Varenne (Chef CTM)', sla: 'SLA 48h', icon: 'HardHat', color: '#059669', bg: '#ecfdf5' },
      { id: 'step_dgs', title: 'Visa de Légalité DGS', actor: 'Nora Delvaux · Directrice Générale (DGS)', sla: 'SLA 24h', icon: 'Landmark', color: '#d97706', bg: '#fffbeb' },
      { id: 'step_maire', title: 'Signature du Maire', actor: 'Camille Rivel · Maire de Keravel-sur-Rive', sla: 'SLA 48h', icon: 'Stamp', color: '#7c3aed', bg: '#f5f3ff' },
      { id: 'step_scellement', title: 'Scellement & Télétransmission @CTES', actor: 'Coffre-fort DGS · Parapheur eIDAS', sla: 'SLA Immédiat', icon: 'ShieldCheck', color: '#1E5A3B', bg: '#ecfdf5' },
    ];
    let prevId = '';
    steps.forEach((st, idx) => {
      newNodes.push({
        id: st.id,
        type: 'bpmnTask',
        position: { x: currentX, y: yCenter },
        data: { title: st.title, actor: st.actor, sla: st.sla, iconName: st.icon, iconColor: st.color, bgColor: st.bg, stepNumber: idx + 1 }
      });
      if (prevId) {
        newEdges.push({
          id: `e-${prevId}-${st.id}`,
          source: prevId,
          sourceHandle: 'right',
          target: st.id,
          targetHandle: 'left',
          type: 'bpmnLiving',
          data: { color: 'blue', curveType: 'smoothstep' }
        });
      }
      prevId = st.id;
      currentX += spacing;
    });

    return { nodes: newNodes, edges: newEdges };
  };

  const initialParsed = useMemo(() => parsePromptToNodesAndEdges(promptText), []);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialParsed.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialParsed.edges);

  const moveTaskStep = useCallback((taskArray: Node[], index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= taskArray.length) return;
    const id1 = taskArray[index].id;
    const id2 = taskArray[targetIdx].id;
    setNodes(prev => {
      const next = prev.map(n => ({ ...n, data: { ...n.data }, position: { ...n.position } }));
      const idx1 = next.findIndex(n => n.id === id1);
      const idx2 = next.findIndex(n => n.id === id2);
      if (idx1 < 0 || idx2 < 0) return prev;
      const pos1 = next[idx1].position;
      next[idx1].position = next[idx2].position;
      next[idx2].position = pos1;
      const num1 = (next[idx1].data as any).stepNumber;
      (next[idx1].data as any).stepNumber = (next[idx2].data as any).stepNumber;
      (next[idx2].data as any).stepNumber = num1;
      [next[idx1], next[idx2]] = [next[idx2], next[idx1]];
      return next;
    });
    setEdges(prev => prev.map(edge => ({
      ...edge,
      source: edge.source === id1 ? id2 : edge.source === id2 ? id1 : edge.source,
      target: edge.target === id1 ? id2 : edge.target === id2 ? id1 : edge.target,
    })));
    toast.success('Ordre des étapes et liaisons BPMN mis à jour.');
  }, [setEdges, setNodes]);

  const cumulativeSla = useMemo(() => {
    let totalHours = 0;
    nodes.forEach((n) => {
      const sla = ((n.data as any)?.sla || '').toLowerCase();
      if (sla.includes('mois')) {
        const m = sla.match(/(\d+)\s*mois/);
        if (m) totalHours += parseInt(m[1], 10) * 30 * 24;
      } else if (sla.includes('j')) {
        const m = sla.match(/(\d+)\s*j/);
        if (m) totalHours += parseInt(m[1], 10) * 24;
      } else if (sla.includes('h')) {
        const m = sla.match(/(\d+)\s*h/);
        if (m) totalHours += parseInt(m[1], 10);
      }
    });
    if (totalHours === 0) return 'Non défini';
    if (totalHours >= 24) {
      const days = Math.round(totalHours / 24);
      return `${days} jour${days > 1 ? 's' : ''} (${totalHours}h)`;
    }
    return `${totalHours} heure${totalHours > 1 ? 's' : ''}`;
  }, [nodes]);

  const handleDownloadModel = () => {
    if (!canEdit) return;
    try {
      const content = JSON.stringify({title: workflowTitle, category: workflowCategory, nodes, edges}, null, 2);
      const url = URL.createObjectURL(new Blob([content], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'modele-circuit-recette.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Le modèle n’a pas pu être téléchargé.');
    }
  };

  const handleGenerateFromPrompt = (overrideText?: string) => {
    const textToUse = overrideText || promptText;
    if (!textToUse.trim()) return;

    const parsed = parsePromptToNodesAndEdges(textToUse);
    setNodes(parsed.nodes);
    setEdges(parsed.edges);

    if (textToUse.toLowerCase().includes('voirie')) {
      setWorkflowTitle("Arrêté de Voirie (CTM)");
      setWorkflowCategory("voirie");
    } else if (textToUse.toLowerCase().includes('marché') || textToUse.toLowerCase().includes('cao')) {
      setWorkflowTitle("Marché Public (CAO)");
      setWorkflowCategory("finances");
    } else if (textToUse.toLowerCase().includes('ccas') || textToUse.toLowerCase().includes('social') || textToUse.toLowerCase().includes('urgence')) {
      setWorkflowTitle("Aide d'Urgence CCAS");
      setWorkflowCategory("social");
    } else {
      setWorkflowTitle("Permis de Construire (ADS)");
      setWorkflowCategory("urbanisme");
    }

    setTimeout(() => fitView({ padding: 0.15, duration: 400 }), 100);
  };

  // Mini toolbar manual node handlers
  const handleAddStepNode = () => {
    const newId = `step_manual_${Date.now()}`;
    const lastNode = nodes[nodes.length - 1];
    const newX = lastNode ? lastNode.position.x + 320 : 100;
    const newY = lastNode ? lastNode.position.y : 180;

    const newNode: Node = {
      id: newId,
      type: 'bpmnTask',
      position: { x: newX, y: newY },
      data: {
        title: 'Nouvelle Étape d’Instruction',
        actor: 'Instructeur Référent',
        sla: 'SLA 48h',
        iconName: 'FileCheck',
        iconColor: '#0284c7',
        bgColor: '#f0f9ff',
        stepNumber: nodes.length + 1,
      },
    };

    setNodes((nds) => [...nds, newNode]);
    if (lastNode) {
      setEdges((eds) => [
        ...eds,
        {
          id: `e-${lastNode.id}-${newId}`,
          source: lastNode.id,
          sourceHandle: 'right',
          target: newId,
          targetHandle: 'left',
          type: 'bpmnLiving',
          data: { color: 'blue', curveType: 'smoothstep' },
        },
      ]);
    }
    toast.success("Nouvelle étape ajoutée au canvas !");
  };

  const handleAddXorGateway = () => {
    const newId = `gw_xor_${Date.now()}`;
    const lastNode = nodes[nodes.length - 1];
    const newX = lastNode ? lastNode.position.x + 300 : 100;
    const newY = lastNode ? lastNode.position.y + 15 : 195;

    const newNode: Node = {
      id: newId,
      type: 'bpmnGateway',
      position: { x: newX, y: newY },
      data: {
        label: 'Décision XOR ?',
        gatewayType: 'exclusive',
      },
    };

    setNodes((nds) => [...nds, newNode]);
    if (lastNode) {
      setEdges((eds) => [
        ...eds,
        {
          id: `e-${lastNode.id}-${newId}`,
          source: lastNode.id,
          sourceHandle: 'right',
          target: newId,
          targetHandle: 'left',
          type: 'bpmnLiving',
          data: { color: 'amber', curveType: 'smoothstep' },
        },
      ]);
    }
    toast.success("Passerelle XOR ajoutée !");
  };

  const handleAddAndGateway = () => {
    const newId = `gw_and_${Date.now()}`;
    const lastNode = nodes[nodes.length - 1];
    const newX = lastNode ? lastNode.position.x + 300 : 100;
    const newY = lastNode ? lastNode.position.y + 15 : 195;

    const newNode: Node = {
      id: newId,
      type: 'bpmnGateway',
      position: { x: newX, y: newY },
      data: {
        label: 'Parallèle (AND)',
        gatewayType: 'parallel',
      },
    };

    setNodes((nds) => [...nds, newNode]);
    if (lastNode) {
      setEdges((eds) => [
        ...eds,
        {
          id: `e-${lastNode.id}-${newId}`,
          source: lastNode.id,
          sourceHandle: 'right',
          target: newId,
          targetHandle: 'left',
          type: 'bpmnLiving',
          data: { color: 'emerald', curveType: 'smoothstep' },
        },
      ]);
    }
    toast.success("Passerelle Parallèle (AND) ajoutée !");
  };

  return (
    <div className="space-y-4 pb-20 sm:pb-4 font-sans text-[#171614]">
      <p className="text-xs text-[#4D4942]">
        {canEdit ? 'Modèle de recette modifiable dans cette session' : 'Modèles fictifs en consultation'}
      </p>
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-3 border-b border-[#DDD7CB]">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className="relative">
            <select
              aria-label="Modèle de circuit"
              value={workflowTitle}
              onChange={(e) => {
                const title = e.target.value;
                setWorkflowTitle(title);
                if (PRESET_MODELS[title]) {
                  setPromptText(PRESET_MODELS[title]);
                  handleGenerateFromPrompt(PRESET_MODELS[title]);
                }
              }}
              className="font-serif text-lg sm:text-xl text-[#171614] bg-transparent border-none focus:outline-none cursor-pointer pr-6 py-0 font-normal"
            >
              <option value="Permis de Construire (ADS)">Permis de Construire (ADS)</option>
              <option value="Arrêté de Voirie (CTM)">Arrêté de Voirie (CTM)</option>
              <option value="Marché Public (CAO)">Marché Public (CAO)</option>
              <option value="Aide d'Urgence CCAS">Aide d'Urgence CCAS</option>
            </select>
          </div>
          <span className="font-mono text-xs text-[#706B62] shrink-0 whitespace-nowrap">
            {nodes.filter(n => n.type === 'bpmnTask' || n.type === 'connectorTask').length} étapes
          </span>
          <span className="font-mono text-xs px-2 py-0.5 rounded-[2px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#171614] shrink-0 whitespace-nowrap">
            SLA cumulé prévisionnel : {cumulativeSla}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap xl:flex-nowrap shrink-0">
          {/* Dual View Segmented Control */}
          <div className="flex items-center border border-[#DDD7CB] rounded-[4px] p-0.5 bg-[#F4F1EA]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded-[2px] text-xs transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#FCFBF8] text-[#171614] font-medium shadow-none'
                  : 'text-[#706B62] hover:text-[#171614]'
              }`}
            >
              Liste
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('bpmn');
                setTimeout(() => fitView({ padding: 0.22 }), 50);
              }}
              className={`px-3 py-1 rounded-[2px] text-xs transition-colors cursor-pointer ${
                viewMode === 'bpmn'
                  ? 'bg-[#FCFBF8] text-[#171614] font-medium shadow-none'
                  : 'text-[#706B62] hover:text-[#171614]'
              }`}
            >
              Graphe
            </button>
          </div>

          {canEdit && <button
            type="button"
            onClick={handleDownloadModel}
            className="px-3 py-1.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#706B62]" aria-hidden="true" />
            <span>Exporter JSON</span>
          </button>}

          {onLaunchSimulation && (
            <button
              type="button"
              onClick={onLaunchSimulation}
              className="px-3.5 py-1.5 rounded-[4px] bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Voir un exemple de suivi</span>
            </button>
          )}
        </div>
      </div>

      {/* Dual View Rendering */}
      {viewMode === 'list' ? (
        <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] divide-y divide-[#DDD7CB]">
          {nodes
            .filter(n => n.type === 'bpmnTask' || n.type === 'connectorTask')
            .map((node, index, taskArray) => {
              const d = node.data as any;
              const isConnector = node.type === 'connectorTask' || (d.title && d.title.includes('@CTES'));

              return (
                <div
                  key={node.id}
                  className="group px-4 py-3.5 hover:bg-[#ECE7DC] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-medium text-[#706B62] w-6 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-[#171614]">
                          {d.title || 'Étape sans titre'}
                        </span>
                        {isConnector && (
                          <span className="font-mono text-[10px] text-[#4D4942] border border-[#BFB7A8] px-1.5 py-0.5 rounded-[2px] uppercase">
                            eIDAS · @CTES
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#706B62] flex items-center gap-1.5 mt-0.5">
                        <span>{d.actor || 'Instructeur Référent'}</span>
                        <span>·</span>
                        <span>{d.sla || 'SLA 48h'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Always visible on touch viewports; hover-reveal on desktop */}
                  {canEdit && <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveTaskStep(taskArray, index, -1)}
                      disabled={index === 0}
                      className="min-w-9 min-h-9 p-2 inline-flex items-center justify-center rounded-[3px] text-[#706B62] hover:text-[#171614] hover:bg-[#FCFBF8] disabled:opacity-20 cursor-pointer"
                      aria-label={`Monter l’étape ${d.title || index + 1}`}
                      title="Monter"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => moveTaskStep(taskArray, index, 1)}
                      disabled={index === taskArray.length - 1}
                      className="min-w-9 min-h-9 p-2 inline-flex items-center justify-center rounded-[3px] text-[#706B62] hover:text-[#171614] hover:bg-[#FCFBF8] disabled:opacity-20 cursor-pointer"
                      aria-label={`Descendre l’étape ${d.title || index + 1}`}
                      title="Descendre"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteCandidate({ id: node.id, title: d.title || 'Étape sans titre' })}
                      className="min-w-9 min-h-9 p-2 inline-flex items-center justify-center rounded-[3px] text-[#706B62] hover:text-[#A62A22] hover:bg-[#FAF0EE] transition-colors cursor-pointer"
                      aria-label={`Supprimer l’étape ${d.title || index + 1}`}
                      title="Supprimer cette étape"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>}
                </div>
              );
            })}

          {canEdit && <button
            type="button"
            onClick={handleAddStepNode}
            className="w-full px-4 py-3 flex items-center gap-2 text-xs font-medium text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter une étape</span>
          </button>}
        </div>
      ) : (
        /* Unified React Flow Canvas */
        <div className="relative w-full h-[380px] sm:h-[580px] mb-4 md:mb-0 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden">
          {/* Discrete Mini-Toolbar in Top-Left Corner : 2 boutons essentiels */}
          {canEdit && <div className="absolute top-3 left-3 right-3 sm:right-auto z-10 flex flex-wrap items-center gap-1 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-1 shadow-none w-fit max-w-[calc(100%-1.5rem)]">
            <button
              type="button"
              onClick={handleAddStepNode}
              className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium text-xs transition-colors cursor-pointer"
              title="Ajouter une étape manuelle"
            >
              <Plus className="w-3 h-3 text-[#171614]" aria-hidden="true" />
              <span>Étape</span>
            </button>
            <div className="w-px h-3.5 bg-[#DDD7CB]" />
            <button
              type="button"
              onClick={handleAddXorGateway}
              className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium text-xs transition-colors cursor-pointer"
              title="Ajouter une décision exclusive (XOR)"
            >
              <Plus className="w-3 h-3 text-[#171614]" aria-hidden="true" />
              <span>Décision (XOR)</span>
            </button>
          </div>}

          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={canEdit ? onNodesChange : undefined}
            onEdgesChange={canEdit ? onEdgesChange : undefined}
            nodesDraggable={canEdit}
            nodesConnectable={canEdit}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={0.2}
            maxZoom={1.5}
            fitView
            fitViewOptions={{ padding: 0.22 }}
            proOptions={{ hideAttribution: true }}
            className="bg-transparent"
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#DDD7CB" />
            <Controls 
              showInteractive={false} 
              className="!bg-[#FCFBF8] !border !border-[#DDD7CB] !shadow-none !rounded-[4px] !text-[#171614] m-2 sm:m-4" 
            />
          </ReactFlow>
        </div>
      )}

      <Dialog open={Boolean(deleteCandidate)} onOpenChange={open => { if (!open) setDeleteCandidate(null); }}>
        <DialogContent className="bg-[#FCFBF8] border-[#DDD7CB] text-[#171614]">
          <DialogHeader>
            <DialogTitle>Supprimer l’étape « {deleteCandidate?.title} » ?</DialogTitle>
            <DialogDescription>
              Les liaisons précédentes et suivantes seront automatiquement raccordées pour préserver la continuité du circuit.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteCandidate(null)}>Annuler</Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!deleteCandidate) return;
                const victim = deleteCandidate;
                setEdges(prev => {
                  const incoming = prev.filter(e => e.target === victim.id);
                  const outgoing = prev.filter(e => e.source === victim.id);
                  const remaining = prev.filter(e => e.source !== victim.id && e.target !== victim.id);
                  const existingPairs = new Set(remaining.map(e => `${e.source}->${e.target}`));
                  const reconnected: Edge[] = [];
                  for (const inc of incoming) {
                    for (const out of outgoing) {
                      if (inc.source === out.target) continue;
                      const key = `${inc.source}->${out.target}`;
                      if (existingPairs.has(key)) continue;
                      existingPairs.add(key);
                      reconnected.push({
                        id: `e-${inc.source}-${out.target}`,
                        source: inc.source,
                        sourceHandle: inc.sourceHandle || 'right',
                        target: out.target,
                        targetHandle: out.targetHandle || 'left',
                        type: 'bpmnLiving',
                        data: out.data || inc.data || { color: 'blue', curveType: 'smoothstep' },
                      });
                    }
                  }
                  return [...remaining, ...reconnected];
                });
                setNodes(prev => prev.filter(n => n.id !== victim.id));
                setDeleteCandidate(null);
                toast.info(`Étape « ${victim.title} » supprimée.`);
              }}
            >
              Supprimer l’étape
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

export function MayorWorkflowDesigner(props: MayorWorkflowDesignerProps) {
  return (
    <ReactFlowProvider>
      <InnerMayorWorkflowDesigner {...props} />
    </ReactFlowProvider>
  );
}
