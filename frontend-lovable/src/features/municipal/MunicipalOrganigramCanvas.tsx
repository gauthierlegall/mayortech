import React, { useState, useEffect, useRef } from 'react';
import { 
  Building2, ZoomIn, ZoomOut, RotateCcw, Download, Printer, 
  Search, Shield, Eye, Filter, Users, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PositionProfileDrawer, OrganigramNode } from './PositionProfileDrawer';

interface OrganigramTopology {
  city: string;
  generated_at: string;
  total_nodes: number;
  total_links: number;
  active_delegations_count: number;
  nodes: OrganigramNode[];
  links: { source: string; target: string; type: string }[];
}

export function MunicipalOrganigramCanvas() {
  const [topology, setTopology] = useState<OrganigramTopology | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<OrganigramNode | null>(null);
  const [activeCommissionFilter, setActiveCommissionFilter] = useState('all');

  // Zoom & Pan state (initial scale 0.68 for perfect 4-column overview without cropping)
  const [scale, setScale] = useState(0.68);
  const [pan, setPan] = useState({ x: 20, y: 90 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLDivElement>(null);

  const fetchTopology = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/municipal/organigram/topology');
      if (!res.ok) throw new Error('Impossible de charger la topologie de l’organigramme.');
      const data: OrganigramTopology = await res.json();
      setTopology(data);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement de l’organigramme.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTopology();
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Left click only
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleZoom = (delta: number) => {
    setScale(prev => Math.min(Math.max(0.4, prev + delta), 2.0));
  };

  const resetView = () => {
    setScale(0.68);
    setPan({ x: 20, y: 90 });
  };

  const handleExportSVG = async () => {
    try {
      const res = await fetch('/api/v1/municipal/organigram/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux'
        },
        body: JSON.stringify({ format: 'svg' })
      });
      if (!res.ok) throw new Error('Erreur lors de la génération de l’export SVG');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `organigramme-keravel-sur-rive-${new Date().toISOString().split('T')[0]}.svg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la génération de l’export SVG');
    }
  };

  const handlePrintA3 = () => {
    window.open('/api/v1/municipal/organigram/export?format=html', '_blank');
  };

  const filteredNodes = (topology?.nodes || []).filter(n => {
    if (activeCommissionFilter === 'all') return true;
    if (n.id === 'node-maire' || n.id === 'node-dgs') return true;
    if (activeCommissionFilter === 'commission-1' && (n.color === '#c2410c')) return true;
    if (activeCommissionFilter === 'commission-2' && (n.color === '#be185d')) return true;
    if (activeCommissionFilter === 'commission-3' && (n.color === '#15803d')) return true;
    if (activeCommissionFilter === 'commission-4' && (n.color === '#6b21a8')) return true;
    return false;
  });

  const nodeMap = new Map((topology?.nodes || []).map(n => [n.id, n]));

  return (
    <div className="flex flex-col h-full min-h-[640px] bg-[#F4F1EA] text-[#171614] select-none overflow-hidden relative cursor-grab active:cursor-grabbing">
      {/* Top Floating Control Bar */}
      <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 bg-[#FCFBF8] p-2.5 sm:p-3 rounded-[4px] border border-[#DDD7CB] shadow-none">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="p-1.5 sm:p-2 bg-[#ECE7DC] text-[#171614] rounded-[3px] border border-[#DDD7CB]">
            <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="text-xs sm:text-sm font-semibold text-[#171614] flex items-center gap-2">
              <span className="hidden sm:inline">Organigramme Réglementaire · Ville de Keravel-sur-Rive</span>
              <span className="sm:hidden">Organigramme Keravel-sur-Rive</span>
              <span className="text-[9px] sm:text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-[2px] bg-[#E8F2EC] text-[#1E5A3B] border border-[#1E5A3B]/30">
                Certifié DGS
              </span>
            </h1>
            <p className="text-[10px] sm:text-[11px] text-[#706B62]">
              Navigation vectorielle · {topology?.total_nodes || 0} entités & commissions
            </p>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="hidden lg:flex items-center gap-1 bg-[#ECE7DC] p-1 rounded-[3px] border border-[#DDD7CB]">
          <button
            onClick={() => setActiveCommissionFilter('all')}
            className={`text-xs px-2.5 py-1 rounded-[2px] transition-all font-medium ${
              activeCommissionFilter === 'all'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/50'
            }`}
          >
            Tous les Pôles
          </button>
          <button
            onClick={() => setActiveCommissionFilter('commission-1')}
            className={`text-xs px-2.5 py-1 rounded-[2px] transition-all font-medium ${
              activeCommissionFilter === 'commission-1'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/50'
            }`}
          >
            1. Finances & CAO
          </button>
          <button
            onClick={() => setActiveCommissionFilter('commission-2')}
            className={`text-xs px-2.5 py-1 rounded-[2px] transition-all font-medium ${
              activeCommissionFilter === 'commission-2'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/50'
            }`}
          >
            2. Enfance & CCAS
          </button>
          <button
            onClick={() => setActiveCommissionFilter('commission-3')}
            className={`text-xs px-2.5 py-1 rounded-[2px] transition-all font-medium ${
              activeCommissionFilter === 'commission-3'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/50'
            }`}
          >
            3. Urbanisme & Ports
          </button>
          <button
            onClick={() => setActiveCommissionFilter('commission-4')}
            className={`text-xs px-2.5 py-1 rounded-[2px] transition-all font-medium ${
              activeCommissionFilter === 'commission-4'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/50'
            }`}
          >
            4. Culture & Asso
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-[#ECE7DC] rounded-[3px] p-0.5 border border-[#DDD7CB]">
            <button
              onClick={() => handleZoom(0.1)}
              className="p-1.5 text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/60 rounded-[2px] transition-colors"
              title="Zoom avant"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-mono px-2 text-[#4D4942]">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => handleZoom(-0.1)}
              className="p-1.5 text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/60 rounded-[2px] transition-colors"
              title="Zoom arrière"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={resetView}
              className="p-1.5 text-[#4D4942] hover:text-[#171614] hover:bg-[#DDD7CB]/60 rounded-[2px] transition-colors border-l border-[#DDD7CB] ml-0.5"
              title="Réinitialiser la vue"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportSVG}
            className="text-xs h-8 bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC] rounded-[3px]"
            title="Télécharger en format vectoriel SVG certifié"
          >
            <Download className="w-3.5 h-3.5 mr-1" />
            SVG
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrintA3}
            className="text-xs h-8 bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC] rounded-[3px]"
            title="Affichage et impression grand format A3 officiel"
          >
            <Printer className="w-3.5 h-3.5 mr-1" />
            Imprimer A3
          </Button>
        </div>
      </div>

      {/* Interactive SVG Canvas Area */}
      <div 
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`flex-1 w-full h-full cursor-grab active:cursor-grabbing relative overflow-hidden`}
        style={{
          backgroundImage: 'radial-gradient(rgba(23, 22, 20, 0.08) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          backgroundColor: '#F4F1EA'
        }}
      >
        <div 
          className="origin-top-left transition-transform duration-75 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`
          }}
        >
          <svg width="1380" height="950" className="overflow-visible">
            {/* Draw links */}
            <g id="canvas-links">
              {(topology?.links || []).map((link, idx) => {
                const src = nodeMap.get(link.source);
                const tgt = nodeMap.get(link.target);
                if (!src || !tgt) return null;

                // Check filter
                if (activeCommissionFilter !== 'all') {
                  const srcMatch = filteredNodes.some(n => n.id === src.id);
                  const tgtMatch = filteredNodes.some(n => n.id === tgt.id);
                  if (!srcMatch || !tgtMatch) return null;
                }

                const sx = (src as any).x !== undefined ? (src as any).x + 122 : 0;
                const sy = (src as any).y !== undefined ? (src as any).y + 55 : 0;
                const tx = (tgt as any).x !== undefined ? (tgt as any).x + 122 : 0;
                const ty = (tgt as any).y !== undefined ? (tgt as any).y : 0;

                const pathData = `M ${sx} ${sy} C ${sx} ${(sy + ty) / 2}, ${tx} ${(sy + ty) / 2}, ${tx} ${ty}`;

                return (
                  <path
                    key={`link-${idx}`}
                    d={pathData}
                    fill="none"
                    stroke="#BFB7A8"
                    strokeWidth="1.5"
                    strokeDasharray={link.type === 'functional' ? '4 4' : 'none'}
                    className="opacity-75 hover:opacity-100 transition-opacity"
                  />
                );
              })}
            </g>

            {/* Draw nodes */}
            <g id="canvas-nodes">
              {filteredNodes.map(node => {
                const x = (node as any).x || 100;
                const y = (node as any).y || 100;
                const isSelected = selectedNode?.id === node.id;

                return (
                  <g
                    key={node.id}
                    data-node-id={node.id}
                    transform={`translate(${x}, ${y})`}
                    onClick={() => setSelectedNode(node)}
                    className="cursor-pointer group"
                  >
                    {/* Node Card Background */}
                    <rect
                      width="245"
                      height="65"
                      rx="3"
                      fill="#FCFBF8"
                      stroke={isSelected ? '#171614' : (node.color || '#DDD7CB')}
                      strokeWidth={isSelected ? '2' : '1'}
                      className="group-hover:brightness-95 transition-all"
                    />

                    {/* Left Accent Stripe */}
                    <rect
                      x="0"
                      y="0"
                      width="4"
                      height="65"
                      rx="2"
                      fill={node.color || '#171614'}
                    />

                    {/* Node Text Content */}
                    <text
                      x="14"
                      y="18"
                      fontSize="9.5"
                      fontWeight="bold"
                      fill={node.color || '#171614'}
                      className="uppercase tracking-wider font-mono"
                    >
                      {node.title.length > 36 ? node.title.slice(0, 34) + '…' : node.title}
                    </text>

                    <text
                      x="14"
                      y="36"
                      fontSize="12.5"
                      fontWeight="600"
                      fill="#171614"
                    >
                      {node.holder}
                    </text>

                    <text
                      x="14"
                      y="52"
                      fontSize="9.5"
                      fill="#706B62"
                      className="font-mono"
                    >
                      {node.matricule} · Niveau {node.niveau} ({node.role})
                    </text>

                    {/* Indicator Badge */}
                    {node.delegation_signature && (
                      <circle
                        cx="230"
                        cy="16"
                        r="4"
                        fill="#1E5A3B"
                      />
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      {/* Profile Drawer Component */}
      <PositionProfileDrawer
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
      />
    </div>
  );
}
