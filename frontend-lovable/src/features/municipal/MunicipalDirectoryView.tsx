import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, Shield, UserCheck, UserX, Search, Filter, 
  KeyRound, FileText, CheckCircle2, AlertTriangle, RefreshCw, Building2,
  Lock, ChevronRight, UserPlus, Eye, ArrowUpRight, XCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { MunicipalJoinSasModal } from './MunicipalJoinSasModal';
import { PositionProfileDrawer, OrganigramNode } from './PositionProfileDrawer';

export interface MunicipalEntry {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  email: string;
  statut: string;
  direction: string;
  poste: string;
  commission_id: string;
  niveau: number;
  role: 'reader' | 'editor' | 'admin';
  delegation_signature: boolean;
  arrete_delegation?: string | null;
  suppleant_id?: string | null;
  telephone?: string | null;
  active: boolean;
  display_name: string;
}

export interface MunicipalDelegation {
  id: string;
  titulaire_id: string;
  suppleant_id: string;
  scope: string;
  start_date: string;
  end_date?: string | null;
  arrete_reference?: string | null;
  active: boolean;
  titulaire: string;
  suppleant: string;
}

const NIVEAU_BADGES: Record<number, { label: string; color: string; desc: string }> = {
  0: { 
    label: 'Niv. 0 · Public', 
    color: 'bg-[#ECE7DC] text-[#706B62] border-[#DDD7CB]', 
    desc: 'Consultation anonyme'
  },
  1: { 
    label: 'Niv. 1 · Lecteur', 
    color: 'bg-[#F4F1EA] text-[#4D4942] border-[#DDD7CB]', 
    desc: 'Conseiller municipal / suppléant'
  },
  2: { 
    label: 'Niv. 2 · Instructeur', 
    color: 'bg-[#1E5A3B]/10 text-[#1E5A3B] border-[#1E5A3B]/30', 
    desc: 'Rédacteur / agent métier instructeur ADS'
  },
  3: { 
    label: 'Niv. 3 · Chef de Service', 
    color: 'bg-[#945A14]/10 text-[#945A14] border-[#945A14]/30', 
    desc: 'Validation technique & ordonnancement'
  },
  4: { 
    label: 'Niv. 4 · Ordonnateur / Élu', 
    color: 'bg-[#16379E]/10 text-[#16379E] border-[#16379E]/30', 
    desc: 'Maire, Adjoints au Maire & Membres CAO'
  },
  5: { 
    label: 'Niv. 5 · DGS / Admin', 
    color: 'bg-[#171614]/10 text-[#171614] border-[#171614]/30', 
    desc: 'Direction Générale des Services & Sceau Régalien'
  }
};

const COMMISSION_META: Record<string, { label: string; short: string; color: string }> = {
  'all': { 
    label: 'Toutes les commissions (Transverse)', 
    short: 'Transverse', 
    color: 'bg-[#ECE7DC] text-[#171614] border-[#DDD7CB]' 
  },
  'commission-1': { 
    label: '1. Finances & Commande Publique', 
    short: '1. Finances & Marchés', 
    color: 'bg-[#1E5A3B]/10 text-[#1E5A3B] border-[#1E5A3B]/20' 
  },
  'commission-2': { 
    label: '2. Enfance & Solidarités (CCAS)', 
    short: '2. Enfance & CCAS', 
    color: 'bg-[#945A14]/10 text-[#945A14] border-[#945A14]/20' 
  },
  'commission-3': { 
    label: '3. Urbanisme, Travaux & Ports', 
    short: '3. Urbanisme & Ports', 
    color: 'bg-[#16379E]/10 text-[#16379E] border-[#16379E]/20' 
  },
  'commission-4': { 
    label: '4. Culture & Vie Associative', 
    short: '4. Culture & Asso', 
    color: 'bg-[#171614]/10 text-[#171614] border-[#DDD7CB]' 
  }
};

export function MunicipalDirectoryView() {
  const [entries, setEntries] = useState<MunicipalEntry[]>([]);
  const [delegations, setDelegations] = useState<MunicipalDelegation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCommission, setSelectedCommission] = useState('all');
  const [selectedNiveau, setSelectedNiveau] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'directory' | 'delegations'>('directory');

  // Modal & Drawer states
  const [showDelegationModal, setShowDelegationModal] = useState(false);
  const [showSasModal, setShowSasModal] = useState(false);
  const [selectedNode, setSelectedNode] = useState<OrganigramNode | null>(null);
  const [selectedTitulaire, setSelectedTitulaire] = useState<MunicipalEntry | null>(null);
  const [suppleantId, setSuppleantId] = useState('');
  const [delegationScope, setDelegationScope] = useState('signature');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState('');
  const [delegationSaving, setDelegationSaving] = useState(false);
  const [arreteRef, setArreteRef] = useState('');
  const [showSecretCode, setShowSecretCode] = useState(false);
  const [revokingEntry, setRevokingEntry] = useState<MunicipalEntry | null>(null);

  const handleInspect = (entry: MunicipalEntry) => {
    setSelectedNode({
      id: entry.id,
      type: 'agent',
      title: entry.poste,
      holder: entry.display_name,
      matricule: entry.matricule,
      niveau: entry.niveau,
      role: entry.role,
      color: entry.niveau >= 4 ? '#7c3aed' : entry.niveau === 3 ? '#d97706' : '#0284c7',
      category: COMMISSION_META[entry.commission_id]?.short || 'Transverse',
      email: entry.email,
      delegation_signature: entry.delegation_signature,
      telephone: entry.telephone || '',
    });
  };

  const fetchDirectory = async () => {
    setLoading(true);
    setError(null);
    try {
      const [resDir, resDel] = await Promise.all([
        fetch('/api/v1/municipal/directory'),
        fetch('/api/v1/municipal/delegations')
      ]);
      if (!resDir.ok) throw new Error('Impossible de charger le répertoire municipal.');
      const dataDir = await resDir.json();
      const dataDel = resDel.ok ? await resDel.json() : [];
      setEntries(dataDir);
      setDelegations(dataDel);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDirectory();
  }, []);

  const handleOpenDelegation = (entry: MunicipalEntry) => {
    setSelectedTitulaire(entry);
    setSuppleantId('');
    setArreteRef(`Arrêté 2026-DEL-${entry.matricule}`);
    setShowDelegationModal(true);
  };

  const handleSaveDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTitulaire || !suppleantId) return;
    setDelegationSaving(true);
    try {
      const res = await fetch('/api/v1/municipal/delegations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Travaux'
        },
        body: JSON.stringify({
          titulaire_id: selectedTitulaire.id,
          suppleant_id: suppleantId,
          scope: delegationScope,
          start_date: startDate,
          end_date: endDate || null,
          arrete_reference: arreteRef || null
        })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Erreur lors de l’enregistrement de la délégation');
      }
      setShowDelegationModal(false);
      toast.success('Délégation enregistrée avec succès.');
      await fetchDirectory();
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de l’enregistrement de la délégation');
    } finally {
      setDelegationSaving(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokingEntry) return;
    try {
      const res = await fetch(`/api/v1/municipal/directory/${revokingEntry.id}/revoke`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'Travaux' }
      });
      if (!res.ok) throw new Error('Erreur lors de la révocation.');
      toast.success(`Habilitations de ${revokingEntry.display_name} révoquées avec succès.`);
      setRevokingEntry(null);
      await fetchDirectory();
    } catch (err: any) {
      toast.error(err.message || 'Erreur lors de la révocation.');
    }
  };

  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = 
        e.display_name.toLowerCase().includes(searchLower) ||
        e.nom.toLowerCase().includes(searchLower) ||
        e.prenom.toLowerCase().includes(searchLower) ||
        e.matricule.toLowerCase().includes(searchLower) ||
        e.poste.toLowerCase().includes(searchLower) ||
        e.direction.toLowerCase().includes(searchLower) ||
        e.email.toLowerCase().includes(searchLower);

      const matchesCommission = selectedCommission === 'all' || e.commission_id === selectedCommission || e.commission_id === 'all';
      const matchesNiveau = selectedNiveau === 'all' || e.niveau.toString() === selectedNiveau;

      return matchesSearch && matchesCommission && matchesNiveau;
    });
  }, [entries, searchTerm, selectedCommission, selectedNiveau]);

  const stats = useMemo(() => {
    const total = entries.length;
    const ordonnateurs = entries.filter(e => e.niveau >= 4).length;
    const instructeurs = entries.filter(e => e.niveau === 2 || e.niveau === 3).length;
    const delegationsCount = delegations.filter(d => d.active).length;
    return { total, ordonnateurs, instructeurs, delegationsCount };
  }, [entries, delegations]);

  return (
    <div className="space-y-4 font-sans text-[#171614]">
      {/* Single Compact Telemetry & Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DDD7CB] pb-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-serif text-base text-[#171614]">Référentiel des Postes & Habilitations</span>
          <span className="text-[#DDD7CB]">|</span>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#706B62]">
            <span className="text-[#171614] font-semibold">{stats.total}</span> agents
            <span>·</span>
            <span className="text-[#16379E] font-semibold">{stats.ordonnateurs}</span> ordonnateurs
            <span>·</span>
            <span className="text-[#1E5A3B] font-semibold">{stats.instructeurs}</span> instructeurs
            <span>·</span>
            <span className="text-[#945A14] font-semibold">{stats.delegationsCount}</span> suppléances
          </div>
        </div>

        {/* Action Controls & Tab switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center border border-[#DDD7CB] rounded-[4px] p-0.5 bg-[#F4F1EA]">
            <button
              onClick={() => setActiveTab('directory')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
                activeTab === 'directory'
                  ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                  : 'text-[#706B62] hover:text-[#171614]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Annuaire ({entries.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('delegations')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-[2px] text-xs transition cursor-pointer ${
                activeTab === 'delegations'
                  ? 'bg-[#FCFBF8] text-[#171614] font-medium border border-[#DDD7CB]'
                  : 'text-[#706B62] hover:text-[#171614]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Délégations ({delegations.length})</span>
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSasModal(true)}
            className="flex items-center gap-1.5 text-xs text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] h-8 rounded-[4px] cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#1E5A3B]" />
            <span>Sas d'Auto-Enrôlement</span>
          </Button>

          <Button 
            variant="outline" 
            size="sm" 
            onClick={fetchDirectory} 
            disabled={loading}
            className="flex items-center gap-1 text-xs text-[#706B62] hover:text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] h-8 rounded-[4px] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[#A62A22]/10 border border-[#A62A22]/30 text-[#A62A22] rounded-[4px] flex items-center gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 text-[#A62A22]" />
          <p className="font-medium">{error}</p>
        </div>
      )}

      {/* Directory Tab View */}
      {activeTab === 'directory' && (
        <div className="space-y-3">
          {/* Controls Bar */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 bg-[#FCFBF8] p-2.5 rounded-[4px] border border-[#DDD7CB]">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#706B62]" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Rechercher par matricule, nom, prénom, direction, poste..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-[2px] border border-[#DDD7CB] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614] placeholder-[#706B62]"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedCommission}
                onChange={e => setSelectedCommission(e.target.value)}
                className="w-full py-1.5 px-2.5 text-xs rounded-[2px] border border-[#DDD7CB] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
              >
                <option value="all">Toutes les commissions</option>
                <option value="commission-1">1. Finances & Commande Publique</option>
                <option value="commission-2">2. Enfance & Solidarités (CCAS)</option>
                <option value="commission-3">3. Urbanisme, Travaux & Ports</option>
                <option value="commission-4">4. Culture & Vie Associative</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedNiveau}
                onChange={e => setSelectedNiveau(e.target.value)}
                className="w-full py-1.5 px-2.5 text-xs rounded-[2px] border border-[#DDD7CB] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
              >
                <option value="all">Tous les niveaux (0 à 5)</option>
                <option value="5">Niveau 5 (DGS & Direction Générale)</option>
                <option value="4">Niveau 4 (Maire & Adjoints Délégués)</option>
                <option value="3">Niveau 3 (Chefs de Service & Pôles)</option>
                <option value="2">Niveau 2 (Instructeurs & Rédacteurs)</option>
                <option value="1">Niveau 1 (Conseillers & Lecteurs)</option>
                <option value="0">Niveau 0 (Invité / Public)</option>
              </select>
            </div>
          </div>

          {/* Quick Filter Pills : Commissions */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-medium text-[#706B62] mr-1 flex items-center gap-1">
              <Filter size={11} /> Commissions :
            </span>
            <button
              onClick={() => setSelectedCommission('all')}
              className={`px-2 py-0.5 rounded-[2px] font-medium transition text-[11px] cursor-pointer ${
                selectedCommission === 'all'
                  ? 'bg-[#171614] text-[#FCFBF8] border border-[#171614]'
                  : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
              }`}
            >
              Toutes
            </button>
            <button
              onClick={() => setSelectedCommission('commission-1')}
              className={`px-2 py-0.5 rounded-[2px] font-medium transition text-[11px] cursor-pointer ${
                selectedCommission === 'commission-1'
                  ? 'bg-[#1E5A3B] text-[#FCFBF8] border border-[#1E5A3B]'
                  : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#1E5A3B] hover:bg-[#ECE7DC]'
              }`}
            >
              1. Finances
            </button>
            <button
              onClick={() => setSelectedCommission('commission-2')}
              className={`px-2 py-0.5 rounded-[2px] font-medium transition text-[11px] cursor-pointer ${
                selectedCommission === 'commission-2'
                  ? 'bg-[#945A14] text-[#FCFBF8] border border-[#945A14]'
                  : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#945A14] hover:bg-[#ECE7DC]'
              }`}
            >
              2. Enfance & CCAS
            </button>
            <button
              onClick={() => setSelectedCommission('commission-3')}
              className={`px-2 py-0.5 rounded-[2px] font-medium transition text-[11px] cursor-pointer ${
                selectedCommission === 'commission-3'
                  ? 'bg-[#16379E] text-[#FCFBF8] border border-[#16379E]'
                  : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#16379E] hover:bg-[#ECE7DC]'
              }`}
            >
              3. Urbanisme & Ports
            </button>
            <button
              onClick={() => setSelectedCommission('commission-4')}
              className={`px-2 py-0.5 rounded-[2px] font-medium transition text-[11px] cursor-pointer ${
                selectedCommission === 'commission-4'
                  ? 'bg-[#171614] text-[#FCFBF8] border border-[#171614]'
                  : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
              }`}
            >
              4. Culture
            </button>
          </div>

          {/* Directory Table */}
          <div className="overflow-x-auto border border-[#DDD7CB] rounded-[4px] bg-[#FCFBF8]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F4F1EA] border-b border-[#DDD7CB] text-[#706B62] font-medium uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 min-w-[260px]">Matricule & Identité</th>
                  <th className="py-2.5 px-3 min-w-[220px]">Direction & Poste</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Commission Rattachée</th>
                  <th className="py-2.5 px-3 min-w-[170px]">Responsabilité & Rôle</th>
                  <th className="py-2.5 px-3 min-w-[150px]">Délégation Signature</th>
                  <th className="py-2.5 px-3 min-w-[170px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD7CB]">
                {filteredEntries.map(entry => {
                  const badge = NIVEAU_BADGES[entry.niveau] || NIVEAU_BADGES[1];
                  const comm = COMMISSION_META[entry.commission_id] || COMMISSION_META['all'];
                  return (
                    <tr key={entry.id} className="hover:bg-[#ECE7DC]/40 transition-colors group">
                      {/* Matricule & Identite */}
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[2px] bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB] font-bold whitespace-nowrap shrink-0">
                            {entry.matricule}
                          </span>
                          <span className="font-medium text-[#171614] text-xs">
                            {entry.display_name}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#706B62] mt-0.5 font-mono">
                          {entry.email}
                        </p>
                      </td>

                      {/* Direction & Poste */}
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[#171614] text-xs">{entry.poste}</p>
                        <p className="text-[10px] text-[#706B62] mt-0.5">{entry.direction}</p>
                      </td>

                      {/* Commission */}
                      <td className="py-2.5 px-3">
                        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-[2px] border inline-block whitespace-nowrap ${comm.color}`}>
                          {comm.short}
                        </span>
                      </td>

                      {/* Responsabilite & Role */}
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-[2px] border inline-block whitespace-nowrap ${badge.color}`}>
                            {badge.label}
                          </span>
                          <span className="text-[9px] text-[#706B62] uppercase tracking-wider font-mono">
                            Rôle : <strong className="text-[#171614] font-medium">{entry.role}</strong>
                          </span>
                        </div>
                      </td>

                      {/* Delegation Signature */}
                      <td className="py-2.5 px-3">
                        {entry.delegation_signature ? (
                          <div className="inline-flex items-center gap-1 text-[11px] text-[#1E5A3B] font-medium bg-[#1E5A3B]/10 px-2 py-0.5 rounded-[2px] border border-[#1E5A3B]/30 whitespace-nowrap">
                            <CheckCircle2 className="w-3 h-3 text-[#1E5A3B]" />
                            <span>Oui</span>
                            {entry.arrete_delegation && (
                              <span className="text-[#1E5A3B]/80 font-mono text-[9px]">({entry.arrete_delegation})</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#706B62]">Non</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-[11px] h-6 px-2 text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[2px]"
                            onClick={() => handleInspect(entry)}
                            title="Consulter la fiche d'habilitation"
                          >
                            <Eye className="w-3 h-3 mr-1 text-[#706B62]" />
                            Fiche
                          </Button>

                          {entry.niveau >= 3 && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-[11px] h-6 px-2 text-[#16379E] border-[#16379E]/30 bg-[#16379E]/5 hover:bg-[#16379E]/10 rounded-[2px]"
                              onClick={() => handleOpenDelegation(entry)}
                              title="Organiser une suppléance"
                            >
                              <KeyRound className="w-3 h-3 mr-1 text-[#16379E]" />
                              Déléguer
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[11px] h-6 px-1.5 text-[#A62A22] hover:text-[#8B221B] hover:bg-[#FAF0EE] rounded-[2px]"
                            onClick={() => setRevokingEntry(entry)}
                            title="Révoquer l'accès"
                          >
                            <UserX className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#706B62]">
                      Aucun profil municipal ne correspond à vos filtres.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delegations Tab View */}
      {activeTab === 'delegations' && (
        <div className="space-y-3">
          <div className="bg-[#945A14]/10 border border-[#945A14]/30 rounded-[4px] p-3.5 text-[#171614] text-xs flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-[#945A14] flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#171614]">Continuité du Service Public & Suppléances (« On Behalf Of »)</p>
              <p className="text-[#706B62] mt-0.5">
                Conformément au Code Général des Collectivités Territoriales (CGCT), toute suppléance active autorise le suppléant à viser ou signer les pièces officielles au nom du titulaire absent.
              </p>
            </div>
          </div>

          <div className="border border-[#DDD7CB] rounded-[4px] bg-[#FCFBF8] overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F4F1EA] border-b border-[#DDD7CB] font-medium text-[#706B62] uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3">Titulaire Absent</th>
                  <th className="py-2.5 px-3">Suppléant Habilité</th>
                  <th className="py-2.5 px-3">Périmètre Délégation</th>
                  <th className="py-2.5 px-3">Période de Validité</th>
                  <th className="py-2.5 px-3">Arrêté Municipal</th>
                  <th className="py-2.5 px-3 text-right">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD7CB]">
                {delegations.map(del => (
                  <tr key={del.id} className="hover:bg-[#ECE7DC]/40 transition-colors">
                    <td className="py-2.5 px-3 font-medium text-[#171614]">{del.titulaire}</td>
                    <td className="py-2.5 px-3 text-[#16379E] font-medium">{del.suppleant}</td>
                    <td className="py-2.5 px-3">
                      <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-[#16379E]/10 text-[#16379E] border border-[#16379E]/20 font-medium">
                        {del.scope}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-mono text-[#706B62]">
                      Du {del.start_date} {del.end_date ? `au ${del.end_date}` : '(indéterminé)'}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-mono text-[#706B62]">
                      {del.arrete_reference || 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {del.active ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-[#1E5A3B]/10 text-[#1E5A3B] font-medium border border-[#1E5A3B]/30">
                          Active
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-[2px] bg-[#ECE7DC] text-[#706B62]">
                          Expirée
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {delegations.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#706B62]">
                      Aucune délégation de suppléance active enregistrée actuellement.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Delegation Form */}
      {showDelegationModal && selectedTitulaire && (
        <div className="fixed inset-0 bg-[#171614]/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#FCFBF8] rounded-[4px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] max-w-lg w-full p-5 space-y-4 border border-[#DDD7CB] text-[#171614]">
            <div className="flex items-center justify-between border-b border-[#DDD7CB] pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#16379E]" />
                <h3 className="font-serif text-base text-[#171614]">
                  Arrêté de Suppléance / Délégation d'Intérim
                </h3>
              </div>
              <button 
                onClick={() => setShowDelegationModal(false)}
                className="text-[#706B62] hover:text-[#171614] text-sm font-semibold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveDelegation} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-[#706B62] mb-1">Titulaire en titre :</label>
                <div className="p-2 rounded-[2px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#171614] font-medium">
                  {selectedTitulaire.display_name} ({selectedTitulaire.poste}) · <span className="font-mono text-[#706B62]">{selectedTitulaire.matricule}</span>
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#706B62] mb-1">
                  Choisir le suppléant désigné (Niveau ≥ 2) :
                </label>
                <select
                  required
                  value={suppleantId}
                  onChange={e => setSuppleantId(e.target.value)}
                  className="w-full p-2 border border-[#DDD7CB] rounded-[2px] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
                >
                  <option value="">-- Sélectionner un agent ou élu --</option>
                  {entries
                    .filter(e => e.id !== selectedTitulaire.id && e.niveau >= 2)
                    .map(e => (
                      <option key={e.id} value={e.id}>
                        {e.display_name} ({e.poste}) · {NIVEAU_BADGES[e.niveau]?.label}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#706B62] mb-1">Périmètre légal :</label>
                  <select
                    value={delegationScope}
                    onChange={e => setDelegationScope(e.target.value)}
                    className="w-full p-2 border border-[#DDD7CB] rounded-[2px] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
                  >
                    <option value="signature">Signature & Ordres de paiement</option>
                    <option value="visa">Visa technique dossiers</option>
                    <option value="commission">Présidence commission</option>
                    <option value="all">Plein exercice (Tous pouvoirs)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#706B62] mb-1">Arrêté municipal :</label>
                  <input
                    type="text"
                    value={arreteRef}
                    onChange={e => setArreteRef(e.target.value)}
                    placeholder="ex: Arrêté 2026-DEL-04"
                    className="w-full p-2 border border-[#DDD7CB] rounded-[2px] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#706B62] mb-1">Date d'effet (début) :</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                    className="w-full p-2 border border-[#DDD7CB] rounded-[2px] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#706B62] mb-1">Date de fin (optionnel) :</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={e => setEndDate(e.target.value)}
                    className="w-full p-2 border border-[#DDD7CB] rounded-[2px] focus:outline-none focus:border-[#171614] bg-[#FFFFFF] text-[#171614]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#DDD7CB]">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setShowDelegationModal(false)}
                  disabled={delegationSaving}
                  className="text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] font-medium text-xs rounded-[4px] cursor-pointer"
                >
                  Annuler
                </Button>
                <Button 
                  type="submit" 
                  disabled={delegationSaving || !suppleantId}
                  className="bg-[#171614] hover:bg-[#2C2A26] text-[#FCFBF8] font-medium text-xs rounded-[4px] cursor-pointer shadow-none"
                >
                  {delegationSaving ? 'Enregistrement...' : 'Activer la Suppléance'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revocation Confirmation Dialog */}
      {revokingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-[2px] bg-[#FAF0EE] text-[#A62A22] flex items-center justify-center border border-[#DDD7CB]">
                  <UserX className="w-3.5 h-3.5" />
                </div>
                <h3 className="text-sm font-semibold text-[#171614]">
                  Révoquer les habilitations
                </h3>
              </div>
              <button
                onClick={() => setRevokingEntry(null)}
                className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-xs text-[#4D4942] space-y-2">
              <p>
                Confirmez-vous la révocation immédiate des habilitations pour :
              </p>
              <div className="bg-[#FFFFFF] border border-[#DDD7CB] p-3 rounded-[4px] font-mono text-[11px] text-[#171614] space-y-0.5">
                <div className="font-semibold text-xs font-sans">{revokingEntry.display_name}</div>
                <div>Matricule : {revokingEntry.matricule}</div>
                <div>Poste : {revokingEntry.poste}</div>
              </div>
              <p className="text-[11px] text-[#706B62]">
                Ses accès à la plateforme et ses délégations actives seront révoqués sur-le-champ.
              </p>
            </div>
            <div className="px-6 py-3 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRevokingEntry(null)}
                className="text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC] cursor-pointer rounded-[4px]"
              >
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={confirmRevoke}
                className="text-xs bg-[#A62A22] text-[#FFFFFF] hover:bg-[#8B221B] cursor-pointer rounded-[4px] font-medium"
              >
                Confirmer la révocation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Sas d'Auto-Enrôlement Modal */}
      <MunicipalJoinSasModal
        isOpen={showSasModal}
        onClose={() => setShowSasModal(false)}
        onSuccess={() => {
          setShowSasModal(false);
          fetchDirectory();
        }}
      />

      {/* Sovereign Position Profile Drawer */}
      <PositionProfileDrawer
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
      />
    </div>
  );
}
