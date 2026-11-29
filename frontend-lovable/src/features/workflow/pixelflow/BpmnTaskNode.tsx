import React from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { 
  Building2, 
  FileCheck, 
  HardHat, 
  Landmark, 
  Stamp, 
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ShieldAlert,
  AlertCircle
} from 'lucide-react';

export interface BpmnTaskNodeData {
  title: string;
  actor: string;
  sla: string;
  iconName: 'Building2' | 'FileCheck' | 'HardHat' | 'Landmark' | 'Stamp' | 'ShieldCheck' | 'ShieldAlert';
  iconColor: string;
  bgColor: string;
  isActive?: boolean;
  isCompleted?: boolean;
  isOverdue?: boolean;
  overdueLabel?: string;
  customBadgeText?: string;
  customBadgeColor?: 'amber' | 'emerald' | 'rose' | 'blue';
  subBadge?: string;
  tokenColor?: 'blue' | 'rose' | 'amber';
  status?: 'pending' | 'active' | 'completed' | 'warning' | 'rejected';
  stepNumber: number;
}

const ICON_MAP = {
  Building2,
  FileCheck,
  HardHat,
  Landmark,
  Stamp,
  ShieldCheck,
  ShieldAlert,
};

export const BpmnTaskNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const nodeData = data as unknown as BpmnTaskNodeData;
  const IconComponent = ICON_MAP[nodeData.iconName] || Building2;
  const isActive = nodeData.isActive;
  const isCompleted = nodeData.isCompleted;
  const isOverdue = nodeData.isOverdue;
  const tokenBg = nodeData.tokenColor === 'rose' ? 'bg-[#A62A22]' : nodeData.tokenColor === 'amber' ? 'bg-[#945A14]' : 'bg-[#16379E]';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('bpmn-node-selected', { detail: { id } }));
  };

  return (
    <div
      data-node-id={id}
      data-testid={`bpmn-task-${id}`}
      onClick={handleClick}
      className={`w-[280px] bg-[#FCFBF8] rounded-[4px] border transition-all duration-150 px-3.5 py-3 relative cursor-pointer group shadow-xs ${
        isOverdue
          ? 'border-[#A62A22] ring-1 ring-[#A62A22]/20 bg-[#FDF5F4]'
          : isActive
          ? 'border-[#16379E] ring-1 ring-[#16379E]/20 bg-[#F5F7FD]'
          : isCompleted
          ? nodeData.customBadgeColor === 'amber'
            ? 'border-[#945A14]/30 bg-[#FAF6EE] hover:border-[#945A14]/50'
            : 'border-[#1E5A3B]/30 bg-[#F4F9F5] hover:border-[#1E5A3B]/50'
          : selected
          ? 'border-[#16379E] ring-1 ring-[#16379E]/20'
          : 'border-[#DDD7CB] hover:border-[#BFB7A8]'
      }`}
    >
      {/* Handles: Left (Target & Source) */}
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#16379E] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#A62A22] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />

      {/* Handles: Top (Target & Source) */}
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#945A14] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />
      <Handle
        type="source"
        position={Position.Top}
        id="top"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#16379E] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />

      {/* Handles: Right (Source & Target) */}
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#16379E] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="right"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#16379E] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />

      {/* Handles: Bottom (Source & Target) */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#A62A22] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="bottom"
        className="!w-2 !h-2 !bg-[#BFB7A8] hover:!bg-[#16379E] !border !border-[#FCFBF8] !rounded-[2px] transition-colors"
      />

      {/* Active Dossier Token Pill */}
      {isActive && (
        <div className={`absolute -top-2.5 right-3 ${tokenBg} text-white font-mono text-[10px] font-medium px-2 py-0.5 rounded-[2px] shadow-xs flex items-center gap-1 z-10 animate-fade-in`}>
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
          <span>PC-2026</span>
        </div>
      )}

      {/* Line 1: Colored icon badge + Short title (2 lines clear without truncate) */}
      <div className="flex items-center gap-2.5">
        <div
          className="w-8 h-8 rounded-[3px] flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: nodeData.bgColor || '#ECE7DC',
            borderColor: `${nodeData.iconColor || '#706B62'}33`,
            color: nodeData.iconColor || '#171614',
          }}
        >
          <IconComponent className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1 min-h-[38px] flex items-center">
          <h3 className="text-sm font-medium text-[#171614] leading-snug line-clamp-2">
            {nodeData.title}
          </h3>
        </div>
      </div>

      {/* Line 2: Subtle Actor + 1 Single SLA Badge or Validated Check */}
      <div className="mt-2.5 pt-2 border-t border-[#DDD7CB] flex items-center justify-between gap-1.5 text-xs">
        <span className="text-[#706B62] text-[10.5px] truncate flex-1 font-medium" title={nodeData.actor}>
          {nodeData.actor}
        </span>

        {nodeData.customBadgeText ? (
          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-[2px] shrink-0 flex items-center gap-1 border ${
            nodeData.customBadgeColor === 'rose'
              ? 'bg-[#FDF5F4] text-[#A62A22] border-[#A62A22]/30'
              : nodeData.customBadgeColor === 'amber'
              ? 'bg-[#FAF6EE] text-[#945A14] border-[#945A14]/30'
              : 'bg-[#F4F9F5] text-[#1E5A3B] border-[#1E5A3B]/30'
          }`}>
            <AlertCircle className={`w-2.5 h-2.5 ${nodeData.customBadgeColor === 'rose' ? 'text-[#A62A22]' : 'text-[#945A14]'}`} />
            <span>{nodeData.customBadgeText}</span>
          </span>
        ) : isOverdue ? (
          <span className="bg-[#FDF5F4] text-[#A62A22] border border-[#A62A22]/30 text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] font-medium shrink-0 flex items-center gap-1">
            <AlertTriangle className="w-2.5 h-2.5 text-[#A62A22]" />
            <span>{nodeData.overdueLabel || 'DÉPASSÉ'}</span>
          </span>
        ) : isCompleted ? (
          <span className="bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 text-[10px] font-medium px-1.5 py-0.5 rounded-[2px] shrink-0 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#1E5A3B]" />
            <span>Validé</span>
          </span>
        ) : (
          <span className="bg-[#ECE7DC] text-[#4D4942] border border-[#DDD7CB] text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] font-medium shrink-0 flex items-center gap-1">
            <Clock className="w-2.5 h-2.5 text-[#706B62]" />
            <span>{nodeData.sla}</span>
          </span>
        )}
      </div>

      {/* Sub-badge indicator (e.g. Délai suspendu · 3 mois usager) */}
      {nodeData.subBadge && (
        <div className="mt-1 pt-1 border-t border-dashed border-[#DDD7CB] flex items-center justify-center">
          <span className="text-[9.5px] font-mono text-[#945A14] bg-[#FAF6EE] px-2 py-0.5 rounded-[2px] border border-[#945A14]/30 flex items-center gap-1">
            <Clock className="w-2.5 h-2.5 text-[#945A14]" />
            <span>{nodeData.subBadge}</span>
          </span>
        </div>
      )}
    </div>
  );
};
