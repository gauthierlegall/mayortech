import React from 'react';
import { X, ShieldCheck, Box, History, FileText, CheckCircle2, Hash, User, Calendar } from 'lucide-react';

export interface PacketData {
  tokenId: string;
  businessKey: string;
  title: string;
  initiator: string;
  scenario: string;
  variables: Record<string, any>;
  trail: { nodeName: string; timestamp: string; status: string }[];
  sealHash?: string;
}

interface DataPacketInspectorModalProps {
  packet: PacketData | null;
  onClose: () => void;
}

export function DataPacketInspectorModal({ packet, onClose }: DataPacketInspectorModalProps) {
  if (!packet) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-fade-in font-sans">
      <div className="relative w-full max-w-2xl bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] shadow-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DDD7CB] bg-[#F4F1EA]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] text-[#171614]">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-sm font-normal text-[#171614]">
                  Inspecteur Régalien Cerfa & BPMN
                </span>
                <span className="px-2 py-0.5 rounded-[2px] text-[10px] bg-[#FAF6EE] text-[#945A14] font-mono border border-[#945A14]/30">
                  EN DIRECT
                </span>
              </div>
              <h3 className="text-xs text-[#706B62] font-mono mt-0.5">
                Dossier : <strong className="text-[#171614]">{packet.businessKey}</strong> (Ville de Keravel-sur-Rive)
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] rounded-[2px] transition cursor-pointer"
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-[#171614]">
          {/* Cerfa Documents Row */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono text-[#706B62] uppercase tracking-wider block">
              Pièces Justificatives Cerfa Scellées
            </span>
            <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
              <span className="px-2 py-1 rounded-[2px] bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 flex items-center gap-1 font-medium">
                <CheckCircle2 size={11} /> Cerfa 13406*12
              </span>
              <span className="px-2 py-1 rounded-[2px] bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 flex items-center gap-1 font-medium">
                <CheckCircle2 size={11} /> PCMI-2 Plan de Masse (1/200)
              </span>
              <span className="px-2 py-1 rounded-[2px] bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 flex items-center gap-1 font-medium">
                <CheckCircle2 size={11} /> PCMI-4 Notice Paysagère
              </span>
              <span className="px-2 py-1 rounded-[2px] bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 flex items-center gap-1 font-medium">
                <CheckCircle2 size={11} /> PCMI-6 Insertion 3D ABF
              </span>
            </div>
          </div>

          {/* Metadata Card */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-[#FAF8F5] border border-[#DDD7CB] rounded-[3px]">
            <div className="space-y-1">
              <span className="text-[10px] text-[#706B62] uppercase font-mono tracking-wider block">Intitulé du Dossier</span>
              <span className="font-medium text-[#171614] block truncate">{packet.title}</span>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-[#706B62] uppercase font-mono tracking-wider block">Initié par</span>
              <div className="flex items-center gap-1.5 font-medium text-[#171614]">
                <User size={13} className="text-[#706B62]" />
                <span>{packet.initiator}</span>
              </div>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-[#706B62] uppercase font-mono tracking-wider block">ID Jeton (Token)</span>
              <span className="text-[#16379E] font-mono text-[11px]">{packet.tokenId}</span>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-[#706B62] uppercase font-mono tracking-wider block">Scénario Actif</span>
              <span className="text-[#945A14] font-medium font-mono">{packet.scenario}</span>
            </div>
          </div>

          {/* Variables Payload */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[#706B62] text-[11px] font-mono uppercase tracking-wider">
              <FileText size={14} className="text-[#16379E]" />
              <span>Variables d'État & Charge Utile (JSON)</span>
            </div>
            <div className="p-3 bg-[#FAF8F5] border border-[#DDD7CB] rounded-[2px] font-mono text-[11px] overflow-x-auto text-[#171614]">
              <pre>{JSON.stringify(packet.variables, null, 2)}</pre>
            </div>
          </div>

          {/* Milestone Trail */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[#706B62] text-[11px] font-mono uppercase tracking-wider">
              <History size={14} className="text-[#16379E]" />
              <span>Trajet des Bâtiments Visités</span>
            </div>
            <div className="space-y-1.5">
              {packet.trail.map((t, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2 bg-[#FAF8F5] border border-[#DDD7CB] rounded-[2px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-[#171614] flex items-center justify-center text-[10px] font-mono">
                      {i + 1}
                    </span>
                    <span className="font-medium text-[#171614]">{t.nodeName}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[#706B62] text-[11px] font-mono">
                    <span>{t.timestamp}</span>
                    <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] bg-[#F4F9F5] text-[#1E5A3B] border border-[#1E5A3B]/30 font-medium">
                      {t.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cryptographic Seal */}
          {packet.sealHash && (
            <div className="p-3 bg-[#F4F9F5] border border-[#1E5A3B]/30 rounded-[3px] flex items-start gap-3">
              <ShieldCheck size={20} className="text-[#1E5A3B] shrink-0 mt-0.5" />
              <div className="space-y-1 overflow-hidden">
                <span className="text-[11px] font-medium text-[#1E5A3B] block">
                  Empreinte Numérique Certifiée SHA-256
                </span>
                <span className="font-mono text-[10px] text-[#1E5A3B] break-all block">
                  {packet.sealHash}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#DDD7CB] bg-[#F4F1EA] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-[2px] bg-[#171614] hover:bg-[#2D2A26] text-[#FCFBF8] font-medium transition active:scale-95 text-xs shadow-xs cursor-pointer"
          >
            Reprendre la Simulation
          </button>
        </div>
      </div>
    </div>
  );
}
