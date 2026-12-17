import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  Clock,
  MapPin,
  Users,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Download,
  Send,
  Vote,
  
  Lock,
  ChevronRight,
  UserCheck,
  ArrowRight,
  Building2,
  ExternalLink,
  Info,
  X,
  Eye,
  Plus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '../workspace/context';
import {formatDate} from '../workspace/model';
import { LEGAL_CITATIONS } from '../workspace/legalCitations';
import { LegalCitationBadge } from '../workspace/LegalCitationBadge';
import { computeCouncilDeadlines, type CouncilStratum } from './council-deadlines.mjs';
import { toast } from 'sonner';
import { Copy, Sparkles } from 'lucide-react';

interface ConvocationInfo {
  clear_days_required: number;
  cgct_article: string;
  population: number;
  stratum_label: string;
  deadline_date: string;
  deadline_human: string;
  alert_message: string;
  status: string;
  status_label: string;
  is_valid: boolean;
}

interface QuorumStats {
  total_members: number;
  present_count: number;
  proxy_count: number;
  absent_count: number;
  total_voters: number;
  quorum_required: number;
  quorum_reached: boolean;
  gauge_label: string;
  percent_present: number;
}

interface CouncilAgendaItem {
  id: string;
  session_id: string;
  item_order: number;
  deliberation_ref: string;
  title: string;
  rapporteur: string;
  summary_note: string;
  vote_result: 'en_attente' | 'adopte' | 'rejete' | 'ajourne';
  votes_pour: number;
  votes_contre: number;
  votes_abstention: number;
  votes_nppv: number;
  transmission_megalis_status: 'en_attente' | 'transmis' | 'accuse_recu';
}

interface CouncilAttendance {
  id: string;
  session_id: string;
  seat_number: number;
  member_name: string;
  group_name: string;
  status: 'present' | 'absent' | 'pouvoir';
  proxy_to: string;
}

interface CouncilSessionDetail {
  id: string;
  title: string;
  session_date: string;
  session_time: string;
  location: string;
  population: number;
  total_members: number;
  status: 'draft' | 'en_cours' | 'closed' | 'archived';
  pv_hash: string;
  closed_at: string;
  closed_by: string;
  notes: string;
  convocation: ConvocationInfo;
  quorum_stats: QuorumStats;
  agenda_items: CouncilAgendaItem[];
  attendances: CouncilAttendance[];
}

type SessionTab = 'convocation' | 'tenue' | 'publication' | 'delais';

function readSessionTabFromHash(): SessionTab {
  if (typeof window === 'undefined') return 'convocation';
  const tab = new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab');
  if (tab === 'tenue' || tab === 'publication' || tab === 'delais') return tab;
  return 'convocation';
}

export function CouncilSessionView() {
  const {api,bootstrap,session:workspaceSession,state}=useWorkspace();
  const isPublicDemo = workspaceSession?.public_demo === true;
  const canWrite = !isPublicDemo && bootstrap?.permissions?.workspace?.write === true;

  const [activeTab, setActiveTab] = useState<SessionTab>(readSessionTabFromHash);
  const [session, setSession] = useState<CouncilSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [actionBusy, setActionBusy] = useState(false);

  // CGCT deadline calculator & PV draft generator
  const [calcDate, setCalcDate] = useState<string>('2026-12-22');
  const [calcStratum, setCalcStratum] = useState<CouncilStratum>('gte_3500');
  const [calcUrgent, setCalcUrgent] = useState<boolean>(false);
  const [debateNotes, setDebateNotes] = useState<string>(
    'Point 1 : Présentation du bilan énergétique des écoles et vote favorable unanime.\nPoint 2 : Débat sur les modalités de versement des subventions 2027 (pièces comptables exigées).'
  );
  const [generatedPvDraft, setGeneratedPvDraft] = useState<string>('');

  useEffect(() => {
    const syncTab = () => setActiveTab(readSessionTabFromHash());
    window.addEventListener('hashchange', syncTab);
    return () => window.removeEventListener('hashchange', syncTab);
  }, []);

  // Quick voting form per item
  const [votingItemId, setVotingItemId] = useState<string | null>(null);
  const [votesPour, setVotesPour] = useState<number>(0);
  const [votesContre, setVotesContre] = useState<number>(0);
  const [votesAbs, setVotesAbs] = useState<number>(0);
  const [votesNppv, setVotesNppv] = useState<number>(0);
  const [selectedItemForSheet, setSelectedItemForSheet] = useState<CouncilAgendaItem | null>(null);

  // Modal ajout de point à l'ordre du jour
  const [isAddAgendaModalOpen, setIsAddAgendaModalOpen] = useState(false);
  const [newDelibRef, setNewDelibRef] = useState('');
  const [newDelibTitle, setNewDelibTitle] = useState('');
  const [newDelibRapporteur, setNewDelibRapporteur] = useState('');
  const [newDelibNote, setNewDelibNote] = useState('');

  const handleAddAgendaItem = async () => {
    if(!session||!canWrite)return;
    if (!newDelibRef.trim() || !newDelibTitle.trim()) {
      setError('Veuillez renseigner au minimum la référence et le titre de la délibération.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch(`/api/v1/council-sessions/${encodeURIComponent(session.id)}/agenda-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Travaux' },
        body: JSON.stringify({
          deliberation_ref: newDelibRef.trim(),
          title: newDelibTitle.trim(),
          rapporteur: newDelibRapporteur.trim(),
          summary_note: newDelibNote.trim() || 'Note explicative de synthèse en cours de rédaction (art. L.2121-12 CGCT).',
        }),
      });
      if (res.ok) {
        setFeedback('Point ajouté à l’ordre du jour avec succès.');
        setIsAddAgendaModalOpen(false);
        setNewDelibTitle('');
        setNewDelibNote('');
        await loadCouncilSession();
      } else {
        const err = await res.json().catch(() => ({}));
        setError(err.detail || 'Erreur lors de l’ajout du point.');
      }
    } catch {
      setError('Erreur réseau lors de l’ajout du point.');
    } finally {
      setActionBusy(false);
    }
  };

  const loadCouncilSession = async () => {
    try {
      setLoading(true);
      setError('');
      const list=await api.councilSessions();
      const first=Array.isArray(list?.items)?list.items[0]:null;
      const detail = first?.id?await api.councilSession(first.id):null;
      setSession(detail);
      if (detail?.session_date && /^\d{4}-\d{2}-\d{2}/.test(detail.session_date)) {
        setCalcDate(detail.session_date.slice(0, 10));
      }
      if (typeof detail?.population === 'number' && detail.population > 0) {
        setCalcStratum(detail.population >= 3500 ? 'gte_3500' : 'lt_3500');
      }
    } catch (e: any) {
      setError(e?.message || 'Erreur lors du chargement de la séance du conseil.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCouncilSession();
  }, []);

  // 1-Click proxy & attendance change
  const handleAttendanceChange = async (memberName: string, newStatus: 'present' | 'absent' | 'pouvoir', proxyTo?: string) => {
    if (!session || !canWrite) return;
    try {
      setActionBusy(true);
      setError('');

      const updatedAttendances = session.attendances.map(a => {
        if (a.member_name === memberName) {
          return {
            ...a,
            status: newStatus,
            proxy_to: newStatus === 'pouvoir' ? (proxyTo || '') : '',
          };
        }
        return a;
      });

      // Optimistic check for 1-proxy lock
      if (newStatus === 'pouvoir' && proxyTo) {
        const proxiesForHolder = updatedAttendances.filter(a => a.status === 'pouvoir' && a.proxy_to === proxyTo);
        if (proxiesForHolder.length > 1) {
          throw new Error(`Verrou légal (art. L. 2121-20 CGCT) : Le conseiller ${proxyTo} détient déjà un mandat.`);
        }
      }

      let resData;
      if (api?.updateCouncilAttendances) {
        resData = await api.updateCouncilAttendances(session.id, {
          attendances: updatedAttendances.map(a => ({
            seat_number: a.seat_number,
            member_name: a.member_name,
            group_name: a.group_name,
            status: a.status,
            proxy_to: a.proxy_to,
          }))
        });
      } else {
        const resp = await fetch(`/api/v1/council-sessions/${session.id}/attendances`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Travaux' },
          body: JSON.stringify({
            attendances: updatedAttendances.map(a => ({
              seat_number: a.seat_number,
              member_name: a.member_name,
              group_name: a.group_name,
              status: a.status,
              proxy_to: a.proxy_to,
            }))
          }),
        });
        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          throw new Error(errData?.detail?.message || errData?.message || 'Échec de la mise à jour de présence.');
        }
        resData = await resp.json();
      }

      setSession(resData);
      setFeedback(`Présence de ${memberName} mise à jour avec succès.`);
      setTimeout(() => setFeedback(''), 4000);
    } catch (e: any) {
      setError(e?.message || 'Échec de la mise à jour de présence.');
    } finally {
      setActionBusy(false);
    }
  };

  // Submit vote
  const handleRecordVote = async (itemId: string) => {
    if (!session || !canWrite) return;
    try {
      setActionBusy(true);
      setError('');

      let resData;
      if (api?.recordCouncilVote) {
        resData = await api.recordCouncilVote(session.id, itemId, {
          votes_pour: votesPour,
          votes_contre: votesContre,
          votes_abstention: votesAbs,
          votes_nppv: votesNppv,
        });
      } else {
        const resp = await fetch(`/api/v1/council-sessions/${session.id}/items/${itemId}/vote`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Travaux' },
          body: JSON.stringify({
            votes_pour: votesPour,
            votes_contre: votesContre,
            votes_abstention: votesAbs,
            votes_nppv: votesNppv,
          }),
        });
        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          throw new Error(errData?.detail?.message || errData?.message || 'Échec de la prise en compte du vote.');
        }
        resData = await resp.json();
      }

      setSession(resData);
      setVotingItemId(null);
      setFeedback('Scrutin enregistré.');
      setTimeout(() => setFeedback(''), 4000);
    } catch (e: any) {
      setError(e?.message || 'Échec de la prise en compte du vote.');
    } finally {
      setActionBusy(false);
    }
  };


  if (loading) {
    return (
      <main className="content p-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-3 text-stone-600">
          <div className="w-5 h-5 border-2 border-[#171614] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Chargement de la séance du Conseil Municipal...</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="content p-6 max-w-7xl mx-auto">
        <div className="bg-white border border-stone-200 rounded-lg p-6 text-center">
          <p className="text-stone-700 mb-4">{error || 'Aucune séance du conseil disponible.'}</p>
          <Button onClick={() => void loadCouncilSession()} className="bg-[#171614] text-white hover:bg-[#2C2A26]">
            Réessayer
          </Button>
        </div>
      </main>
    );
  }

  const presentCouncilors = session.attendances.filter(a => a.status === 'present');

  return (
    <main className="content p-6 max-w-7xl mx-auto space-y-6" data-testid="council-session-view">
      {/* 1. Header de séance - 2 lignes sobres + badge quorum + bouton outline */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h1 className="text-lg sm:text-xl font-serif font-normal text-[#171614] tracking-tight">
                {session.title || 'Conseil municipal'} · {formatDate(session.session_date,'Date à préciser',true)}{session.session_time?' à '+session.session_time.replace(':','h'):''}
              </h1>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  session.quorum_stats.quorum_reached
                    ? 'bg-[#E8F2EC] text-[#1E5A3B] border-[#1E5A3B]/30'
                    : 'bg-[#FAF3E7] text-[#945A14] border-[#945A14]/30'
                }`}
              >
                {session.quorum_stats.quorum_reached
                  ? `Quorum atteint (${session.quorum_stats.present_count}/${session.quorum_stats.total_members})`
                  : `Quorum non atteint (${session.quorum_stats.present_count}/${session.quorum_stats.quorum_required} requis)`}
              </span>
            </div>
            <p className="text-xs text-[#706B62] font-medium mt-0.5">
              {[session.location,session.total_members?session.total_members+' élus':null,state.organization].filter(Boolean).join(' · ')}
            </p>
          </div>

          {!isPublicDemo && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={`/api/v1/council-sessions/${encodeURIComponent(session.id)}/dossier-elus.pdf`}
                download
                data-testid="btn-generate-dossier-pdf"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] font-medium text-xs transition-colors cursor-pointer shrink-0"
              >
                <Download size={14} className="text-[#706B62]" />
                <span>Dossier des élus (PDF)</span>
              </a>
            </div>
          )}
        </div>

        {/* 4 Clean Civic Craft Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-3 border-t border-[#DDD7CB]">
          <button
            type="button"
            data-testid="tab-convocation"
            onClick={() => setActiveTab('convocation')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'convocation'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
            }`}
          >
            <FileText size={14} />
            Ordre du jour & Convocation
          </button>
          <button
            type="button"
            data-testid="tab-tenue"
            onClick={() => setActiveTab('tenue')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'tenue'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
            }`}
          >
            <Users size={14} />
            Tenue de séance & Quorum
            <span className={`ml-1 text-[11px] px-1.5 py-0.2 rounded-[2px] font-mono ${activeTab === 'tenue' ? 'bg-[#2B2925] text-[#FCFBF8]' : 'bg-[#FCFBF8] border border-[#DDD7CB] text-[#171614]'}`}>
              {session.quorum_stats.present_count}/{session.quorum_stats.total_members}
            </span>
          </button>
          <button
            type="button"
            data-testid="tab-publication"
            onClick={() => setActiveTab('publication')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'publication'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
            }`}
          >
            <ShieldCheck size={14} />
            Procès-verbal & Actes
          </button>
          <button
            type="button"
            data-testid="tab-delais"
            onClick={() => setActiveTab('delais')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-[4px] transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === 'delais'
                ? 'bg-[#171614] text-[#FCFBF8]'
                : 'text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]'
            }`}
          >
            <CalendarDays size={14} />
            Calculateur délais CGCT
          </button>
        </div>
      </div>

      {/* Notifications / Erreurs */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ONGLET 1 : ORDRE DU JOUR & CONVOCATION */}
      {/* ========================================================================= */}
      {activeTab === 'convocation' && (
        <div className="space-y-4">
          {/* Bandeau d'alerte CGCT légal - 1 seule ligne compacte */}
          <div
            data-testid="cgct-alert-banner"
            className="bg-[#E8F2EC] border border-[#1E5A3B]/30 rounded-[4px] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#171614]"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E5A3B]">
                <CheckCircle2 size={14} className="text-[#1E5A3B] shrink-0" />
                {session.convocation.status_label||'État de la convocation'}
              </span>
              <span className="text-[#706B62]">{session.convocation.alert_message}</span>
            </div>
            {session.convocation.deadline_human&&<span className="text-[11px] text-[#706B62] font-mono hidden sm:inline">{session.convocation.deadline_human}</span>}
          </div>

          {/* Liste ordonnée des délibérations - Surface plate avec hairlines */}
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DDD7CB] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
                  Ordre du jour arrêté ({session.agenda_items.length} délibérations)
                </h2>
                <p className="text-xs text-[#706B62] mt-0.5">
                  Projets d'actes rattachés aux circuits de validation et soumis à l'approbation du conseil.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canWrite && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsAddAgendaModalOpen(true)}
                    className="text-xs rounded-[4px] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] font-medium"
                  >
                    <Plus size={13} className="mr-1 text-[#706B62]" />
                    Ajouter un point à l'ordre du jour
                  </Button>
                )}
                <span className="text-xs font-mono text-[#706B62] hidden md:inline">
                  {formatDate(session.session_date, 'Date à préciser', true)}
                </span>
              </div>
            </div>

            <div className="divide-y divide-[#DDD7CB]">
              {session.agenda_items.map((item, index) => (
                <div
                  key={item.id}
                  data-testid={`delib-card-${item.deliberation_ref}`}
                  className="px-4 py-3 hover:bg-[#ECE7DC] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 group cursor-pointer"
                  onClick={() => setSelectedItemForSheet(item)}
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-medium text-[#706B62] w-5 shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#171614]">
                        {item.deliberation_ref}
                      </span>
                      {item.vote_result === 'adopte' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-[#1E5A3B] font-medium">
                          ✓ Adopté ({item.votes_pour} Pour)
                        </span>
                      ) : item.vote_result === 'rejete' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-[#A62A22] font-medium">
                          ✗ Rejeté
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[#945A14] font-medium">
                          · Prêt au vote
                        </span>
                      )}
                      {item.transmission_megalis_status === 'transmis' && (
                        <span className="font-mono text-[10px] text-[#4D4942] border border-[#BFB7A8] px-1.5 py-0.5 rounded-[2px] uppercase">
                          @CTES
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-medium text-[#171614] leading-snug group-hover:text-[#172947] transition-colors">
                      {item.title}
                    </h3>

                    <div className="flex items-center gap-2 text-xs text-[#706B62] pt-0.5 flex-wrap">
                      <span>Rapporteur : <strong className="text-[#171614] font-medium">{item.rapporteur}</strong></span>
                      {!isPublicDemo && <><span>·</span><span>Visa juridique DGS : Conforme CGCT</span></>}
                      <span>·</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedItemForSheet(item);
                        }}
                        className="text-[#171614] underline decoration-[#BFB7A8] hover:decoration-[#171614] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText size={12} />
                        <span>Note explicative de synthèse (art. L.2121-12 CGCT)</span>
                      </button>
                    </div>
                  </div>

                  {canWrite && <div className="shrink-0 flex items-center pt-2 md:pt-0">
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTab('tenue');
                        setVotingItemId(item.id);
                        setVotesPour(item.votes_pour ?? 0);
                        setVotesContre(item.votes_contre || 0);
                        setVotesAbs(item.votes_abstention ?? 0);
                        setVotesNppv(item.votes_nppv || 0);
                      }}
                      className="text-xs h-7 px-3 rounded-[2px] bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] font-medium cursor-pointer"
                    >
                      <Vote size={13} className="mr-1.5" />
                      {item.vote_result === 'adopte' ? 'Scrutin' : 'Voter'}
                    </Button>
                  </div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* ONGLET 2 : TENUE DE SÉANCE & QUORUM */}
      {/* ========================================================================= */}
      {activeTab === 'tenue' && (
        <div className="space-y-4">
          {/* Jauge sobre de Quorum CGCT */}
          <div
            data-testid="quorum-gauge-card"
            className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#171614] tracking-tight">
                    {session.quorum_stats.gauge_label}
                  </h3>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-[2px] bg-[#E8F2EC] text-[#1E5A3B] border border-[#1E5A3B]/30">
                    Majorité absolue : {session.quorum_stats.quorum_required} requis
                  </span>
                </div>
                <p className="text-xs text-[#706B62] mt-1">
                  Article L. 2121-17 du CGCT : le conseil municipal délibère valablement lorsque
                  la majorité de ses membres en exercice est présente physiquement.
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs tabular-nums text-[#706B62] bg-[#F4F1EA] p-2.5 rounded-[2px] border border-[#DDD7CB]">
                <div>
                  <span className="font-semibold text-[#171614]">{session.quorum_stats.present_count}</span> Présents
                </div>
                <div>
                  <span className="font-semibold text-[#171614]">{session.quorum_stats.proxy_count}</span> Pouvoirs
                </div>
                <div>
                  <span className="font-semibold text-[#171614]">{session.quorum_stats.absent_count}</span> Absents
                </div>
                <div className="border-l border-[#DDD7CB] pl-3">
                  Total votants : <span className="font-bold text-[#171614]">{session.quorum_stats.total_voters}</span> / {session.quorum_stats.total_members}
                </div>
              </div>
            </div>

            {/* Barre de progression sobre */}
            <div className="w-full bg-[#ECE7DC] rounded-full h-2 overflow-hidden">
              <div
                className="bg-[#1E5A3B] h-2 rounded-full transition-all duration-300"
                style={{ width: `${session.quorum_stats.percent_present}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[11px] text-[#706B62] mt-1.5 font-medium">
              <span>0 élu</span>
              <span className="text-[#171614] font-semibold">Seuil légal de quorum (17)</span>
              <span>{session.quorum_stats.total_members} élus</span>
            </div>
          </div>

          {/* Grille 2 colonnes : Liste des élus & Scrutin rapide */}
          <div className={canWrite ? 'grid grid-cols-1 lg:grid-cols-12 gap-4' : ''}>
            {/* Colonne Gauche : Table des conseillers et gestion des pouvoirs (7 cols) */}
            <div className="lg:col-span-7 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#DDD7CB]">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
                    Table du Conseil ({session.attendances.length} membres)
                  </h3>
                  <p className="text-[11px] text-[#706B62]">
                    {canWrite ? <>Gestion des présences et des pouvoirs (art. L. 2121-20).</> : 'Présences et procurations enregistrées.'}
                  </p>
                </div>
              </div>

              <div
                role="region"
                aria-label="Présences et procurations du conseil"
                tabIndex={0}
                className="max-h-[520px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-[#DDD7CB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171614]"
              >
                {session.attendances.map(att => (
                  <div
                    key={att.id}
                    data-testid={`attendance-row-${att.seat_number}`}
                    className="pt-2 pb-1.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-[2px] bg-[#F4F1EA] text-[#706B62] font-mono text-[10px] flex items-center justify-center shrink-0 border border-[#DDD7CB]">
                        {att.seat_number}
                      </span>
                      <div className="truncate">
                        <span className="font-semibold text-[#171614] truncate block">
                          {att.member_name}
                        </span>
                        <span className="text-[10px] text-[#706B62] truncate block">
                          {att.group_name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {att.status === 'pouvoir' && (
                        <div className="text-[11px] bg-[#FAF3E7] text-[#945A14] px-2 py-0.5 rounded-[2px] border border-[#945A14]/30 flex items-center gap-1">
                          <span>Pouvoir à :</span>
                          <strong className="truncate max-w-[110px]">{att.proxy_to}</strong>
                        </div>
                      )}

                      {canWrite ? (
                        <select
                          aria-label={`Statut de ${att.member_name}`}
                          value={att.status}
                          disabled={actionBusy}
                          onChange={(e) => {
                            const nextStatus = e.target.value as 'present' | 'pouvoir' | 'absent';
                            if (nextStatus === 'pouvoir') {
                              const availableHolder = presentCouncilors.find(
                                p => p.member_name !== att.member_name && !session.attendances.some(other => other.status === 'pouvoir' && other.proxy_to === p.member_name)
                              );
                              const holderName = availableHolder ? availableHolder.member_name : presentCouncilors[0]?.member_name;
                              void handleAttendanceChange(att.member_name, 'pouvoir', holderName);
                            } else {
                              void handleAttendanceChange(att.member_name, nextStatus);
                            }
                          }}
                          className={`h-7 px-2 rounded-[2px] border text-[11px] font-medium cursor-pointer transition-colors ${
                            att.status === 'present'
                              ? 'bg-[#E8F2EC] text-[#1E5A3B] border-[#1E5A3B]/35'
                              : att.status === 'pouvoir'
                              ? 'bg-[#FAF3E7] text-[#945A14] border-[#945A14]/35'
                              : 'bg-[#F4F1EA] text-[#4D4942] border-[#DDD7CB]'
                          }`}
                        >
                          <option value="present">Présent</option>
                          <option value="pouvoir">Pouvoir</option>
                          <option value="absent">Absent</option>
                        </select>
                      ) : att.status !== 'pouvoir' && (
                        <span className="px-2 py-1 text-[11px] font-medium text-[#171614]">
                          {att.status === 'present' ? 'Présent' : 'Absent'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Colonne Droite : Enregistrement rapide des votes (5 cols) */}
            {canWrite && <div className="lg:col-span-5 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
                  Enregistrement des scrutins
                </h3>
                <p className="text-[11px] text-[#706B62]">
                  Votes par point à l'ordre du jour (Pour, Contre, Abstention, NPPV art. L. 2131-11).
                </p>
              </div>

              {/* Sélection de la délibération */}
              <div className="space-y-3">
                <label className="text-xs font-medium text-[#706B62] block">
                  Délibération en cours d'examen :
                </label>
                <select
                  data-testid="select-delib-vote"
                  value={votingItemId || session.agenda_items[0]?.id}
                  onChange={e => {
                    const sel = session.agenda_items.find(it => it.id === e.target.value);
                    if (sel) {
                      setVotingItemId(sel.id);
                      setVotesPour(sel.votes_pour ?? 0);
                      setVotesContre(sel.votes_contre || 0);
                      setVotesAbs(sel.votes_abstention ?? 0);
                      setVotesNppv(sel.votes_nppv || 0);
                    }
                  }}
                  className="w-full text-xs font-medium bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] p-2 text-[#171614] focus:outline-none focus:border-[#171614]"
                >
                  {session.agenda_items.map(it => (
                    <option key={it.id} value={it.id}>
                      {it.deliberation_ref} - {it.title.slice(0, 45)}...
                    </option>
                  ))}
                </select>

                {/* Détail de la délibération sélectionnée */}
                {(() => {
                  const currentItem = session.agenda_items.find(it => it.id === (votingItemId || session.agenda_items[0]?.id));
                  if (!currentItem) return null;
                  return (
                    <div className="bg-[#F4F1EA] p-3 rounded-[2px] border border-[#DDD7CB] text-xs space-y-1">
                      <div className="font-bold text-[#171614]">{currentItem.deliberation_ref}</div>
                      <div className="font-medium text-[#171614]">{currentItem.title}</div>
                      <div className="text-[11px] text-[#706B62]">Rapporteur : {currentItem.rapporteur}</div>
                    </div>
                  );
                })()}

                {/* Saisie rapide des 4 compteurs */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="bg-[#E8F2EC] border border-[#1E5A3B]/30 p-2.5 rounded-[2px]">
                    <label className="text-[11px] font-bold text-[#1E5A3B] uppercase block mb-1">
                      Pour
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={session.quorum_stats.total_voters}
                      value={votesPour}
                      onChange={e => setVotesPour(Number(e.target.value))}
                      className="w-full text-lg font-bold text-[#1E5A3B] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 py-1 tabular-nums focus:outline-none"
                    />
                  </div>

                  <div className="bg-[#FDF2F2] border border-[#A62A22]/30 p-2.5 rounded-[2px]">
                    <label className="text-[11px] font-bold text-[#A62A22] uppercase block mb-1">
                      Contre
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={session.quorum_stats.total_voters}
                      value={votesContre}
                      onChange={e => setVotesContre(Number(e.target.value))}
                      className="w-full text-lg font-bold text-[#A62A22] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 py-1 tabular-nums focus:outline-none"
                    />
                  </div>

                  <div className="bg-[#F4F1EA] border border-[#DDD7CB] p-2.5 rounded-[2px]">
                    <label className="text-[11px] font-bold text-[#706B62] uppercase block mb-1">
                      Abstention
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={session.quorum_stats.total_voters}
                      value={votesAbs}
                      onChange={e => setVotesAbs(Number(e.target.value))}
                      className="w-full text-lg font-bold text-[#171614] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 py-1 tabular-nums focus:outline-none"
                    />
                  </div>

                  <div className="bg-[#FAF3E7] border border-[#945A14]/30 p-2.5 rounded-[2px]">
                    <label className="text-[11px] font-bold text-[#945A14] uppercase block mb-1" title="Ne prend pas part au vote (conflit d'intérêts)">
                      NPPV (art. L. 2131-11)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={session.quorum_stats.total_voters}
                      value={votesNppv}
                      onChange={e => setVotesNppv(Number(e.target.value))}
                      className="w-full text-lg font-bold text-[#945A14] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 py-1 tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                {/* 1-Click preset */}
                <div className="flex items-center gap-2 pt-1 text-xs">
                  <span className="text-[#706B62] font-medium text-[11px]">Raccourci :</span>
                  <button
                    type="button"
                    onClick={() => {
                      setVotesPour(session.quorum_stats.total_voters);
                      setVotesContre(0);
                      setVotesAbs(0);
                      setVotesNppv(0);
                    }}
                    className="text-[11px] px-2 py-0.5 rounded-[2px] bg-[#E8F2EC] text-[#1E5A3B] border border-[#1E5A3B]/30 hover:bg-[#E8F2EC]/80 transition-colors cursor-pointer"
                  >
                    Unanimité ({session.quorum_stats.total_voters} Pour)
                  </button>
                </div>

                {/* Total check */}
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#DDD7CB] text-[#706B62]">
                  <span>Suffrages exprimés + NPPV :</span>
                  <span className="font-bold tabular-nums text-[#171614]">
                    {votesPour + votesContre + votesAbs + votesNppv} / {session.quorum_stats.total_voters} voix
                  </span>
                </div>

                {/* Bouton d'enregistrement */}
                <Button
                  data-testid="btn-record-vote"
                  onClick={() => void handleRecordVote(votingItemId || session.agenda_items[0]?.id)}
                  disabled={actionBusy}
                  className="w-full bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] font-medium text-xs py-2.5 rounded-[2px] cursor-pointer"
                >
                  <CheckCircle2 size={14} className="mr-2" />
                  Enregistrer le vote au Procès-Verbal
                </Button>
              </div>
            </div>}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ONGLET 3 : PROCÈS-VERBAL & PUBLICATION (@CTES) */}
      {/* ========================================================================= */}
      {activeTab === 'publication' && (
        <div className="space-y-4">
          {/* Synthèse des délibérations adoptées */}
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DDD7CB] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
                  Délibérations examinées
                </h3>
                <p className="text-xs text-[#706B62] mt-0.5">
                  Ordonnance n° 2021-1310 du 7 octobre 2021 · Affichage obligatoire sous 8 jours à la porte de la mairie et mise en ligne.
                </p>
              </div>

            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F1EA] text-[#706B62] uppercase text-[10px] tracking-wider border-b border-[#DDD7CB]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Référence</th>
                    <th className="py-2.5 px-3 font-semibold">Objet de la délibération</th>
                    <th className="py-2.5 px-3 font-semibold">Rapporteur</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Décision</th>
                    {!isPublicDemo && <th className="py-2.5 px-3 font-semibold text-center">Télétransmission @CTES</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD7CB]">
                  {session.agenda_items.map(it => (
                    <tr key={it.id} className="hover:bg-[#ECE7DC] transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-[#171614] whitespace-nowrap">
                        {it.deliberation_ref}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#171614] max-w-md">
                        {it.title}
                        {it.vote_result !== 'en_attente' && <div className="text-[11px] text-[#706B62] mt-0.5">
                          Scrutin : {it.votes_pour} Pour, {it.votes_contre} Contre, {it.votes_abstention} Abs, {it.votes_nppv} NPPV
                        </div>}
                      </td>
                      <td className="py-3 px-3 text-[#706B62]">
                        {it.rapporteur}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {it.vote_result === 'adopte' ? (
                          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] text-[11px] font-bold bg-[#E8F2EC] text-[#1E5A3B] border border-[#1E5A3B]/30">
                            ADOPTÉE
                          </span>
                        ) : it.vote_result === 'rejete' ? (
                          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] text-[11px] font-bold bg-[#FDF2F2] text-[#A62A22] border border-[#A62A22]/30">
                            REJETÉE
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] text-[11px] font-medium bg-[#F4F1EA] text-[#706B62]">
                            {it.vote_result === 'ajourne' ? 'AJOURNÉE' : 'EN ATTENTE DE VOTE'}
                          </span>
                        )}
                      </td>
                      {!isPublicDemo && <td className="py-3 px-3 text-center">
                        Télétransmission indisponible
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Générateur structuré de Procès-verbal L.2121-15 & Fiches-décisions */}
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614] flex items-center gap-2">
                  <Sparkles size={14} className="text-[#4D4942]" aria-hidden="true" />
                  Générateur de brouillon PV (art. L. 2121-15) & Fiches-décisions
                </h3>
                <p className="text-xs text-[#706B62] mt-0.5">
                  Assemble automatiquement présences, pouvoirs, résultats des votes et notes de séance en un projet prêt à relire.
                </p>
              </div>
              <LegalCitationBadge citation={LEGAL_CITATIONS['cgct-l2121-15']} />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pv-debate-notes" className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
                Notes de débats / extraits de séance
              </label>
              <textarea
                id="pv-debate-notes"
                rows={3}
                value={debateNotes}
                onChange={(e) => setDebateNotes(e.target.value)}
                className="w-full p-2.5 rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-xs text-[#171614] leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const presents = session.attendances.filter((a) => a.status === 'present').map((a) => a.member_name);
                  const proxies = session.attendances
                    .filter((a) => a.status === 'pouvoir')
                    .map((a) => `${a.member_name} -> ${a.proxy_to || 'mandataire'}`);
                  const decisionCards = session.agenda_items.map((it, idx) => {
                    const voteSummary =
                      it.vote_result === 'adopte'
                        ? `Adoptée (${it.votes_pour} Pour, ${it.votes_contre} Contre, ${it.votes_abstention} Abst., ${it.votes_nppv} NPPV)`
                        : it.vote_result === 'rejete'
                        ? 'Rejetée'
                        : 'En attente de scrutin';
                    return [
                      `### Fiche-décision ${idx + 1} · ${it.deliberation_ref}`,
                      `- **Objet** : ${it.title}`,
                      `- **Rapporteur** : ${it.rapporteur || 'À préciser'}`,
                      `- **Vote** : ${voteSummary}`,
                      `- **Synthèse proposée** : ${it.summary_note || 'À compléter avant signature.'}`,
                      `- **Contrôle humain** : Rapprocher l’extrait des pièces officielles, vérifier les visas et le décompte exact avant arrêt du PV.`,
                    ].join('\n');
                  });
                  const draft = [
                    `# PROCÈS-VERBAL PROVISOIRE — ${session.title || 'CONSEIL MUNICIPAL'}`,
                    `Date : ${formatDate(session.session_date, 'À préciser', true)} · Lieu : ${session.location || 'Mairie'}`,
                    `Quorum : ${session.quorum_stats.present_count} présents sur ${session.quorum_stats.total_members} (${session.quorum_stats.quorum_reached ? 'Quorum atteint' : 'Quorum non atteint'})`,
                    `Présents (${presents.length}) : ${presents.join(', ') || 'Aucun'}`,
                    `Pouvoirs (${proxies.length}) : ${proxies.join(' ; ') || 'Aucun'}`,
                    '',
                    '## Teneur synthétique des débats',
                    debateNotes.trim() || 'Aucune note saisie.',
                    '',
                    '## Délibérations examinées & Fiches-décisions',
                    ...decisionCards,
                    '',
                    '---',
                    'Mention légale (L. 2121-15 CGCT) : Brouillon préparatoire généré localement — relecture, approbation en début de séance suivante et signature du maire et du secrétaire requises.',
                  ].join('\n');
                  setGeneratedPvDraft(draft);
                  toast.success('Brouillon de procès-verbal L.2121-15 structuré.');
                }}
                className="bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] text-xs cursor-pointer"
              >
                <Sparkles size={13} className="mr-1.5" aria-hidden="true" />
                Structurer le brouillon PV L.2121-15
              </Button>

              {generatedPvDraft && (
                <details className="relative">
                  <summary className="list-none inline-flex items-center gap-1.5 h-8 px-3 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-xs font-medium text-[#171614] cursor-pointer">
                    <Download size={13} aria-hidden="true" />
                    Exporter ▾
                  </summary>
                  <div className="absolute left-0 bottom-full mb-1.5 z-20 min-w-[175px] rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] shadow-sm p-1 flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.currentTarget.closest('details')?.removeAttribute('open');
                        await navigator.clipboard.writeText(generatedPvDraft);
                        toast.success('Brouillon PV copié.');
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs text-[#171614] hover:bg-[#ECE7DC] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy size={13} aria-hidden="true" />
                      Copier le PV
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.closest('details')?.removeAttribute('open');
                        const blob = new Blob([generatedPvDraft], { type: 'text/markdown;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `pv-conseil-${session.session_date?.slice(0, 10) || 'brouillon'}.md`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs text-[#171614] hover:bg-[#ECE7DC] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download size={13} aria-hidden="true" />
                      Télécharger (.md)
                    </button>
                  </div>
                </details>
              )}
            </div>

            {generatedPvDraft && (() => {
              const presents = session.attendances.filter((a) => a.status === 'present');
              const proxies = session.attendances.filter((a) => a.status === 'pouvoir');
              return (
                <div className="rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#DDD7CB]">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#706B62]">
                        Procès-verbal provisoire · Art. L. 2121-15 CGCT
                      </span>
                      <h4 className="text-sm font-serif font-semibold text-[#171614] mt-0.5">
                        {session.title || 'Conseil Municipal'}
                      </h4>
                      <p className="text-xs text-[#4D4942] mt-0.5">
                        {formatDate(session.session_date, 'À préciser', true)} · {session.location || 'Mairie'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded-[2px] bg-[#E8F2EC] text-[#1E5A3B] border border-[#1E5A3B]/25">
                        Présents : {presents.length}/{session.quorum_stats.total_members}
                      </span>
                      <span className="px-2 py-0.5 rounded-[2px] bg-[#F4F1EA] text-[#171614] border border-[#DDD7CB]">
                        Pouvoirs : {proxies.length}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-[3px] bg-[#F4F1EA] border border-[#DDD7CB] p-3 space-y-1 text-xs">
                    <strong className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
                      Teneur synthétique des débats
                    </strong>
                    <p className="text-[#171614] leading-relaxed whitespace-pre-line">
                      {debateNotes.trim() || 'Aucune note saisie.'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <strong className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] block">
                      Fiches-décisions ({session.agenda_items.length})
                    </strong>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {session.agenda_items.map((it, idx) => (
                        <article
                          key={it.id}
                          className="rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] p-3 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#171614] whitespace-nowrap">
                              Fiche {idx + 1} · {it.deliberation_ref}
                            </span>
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] text-[10px] font-semibold ${
                                it.vote_result === 'adopte'
                                  ? 'bg-[#E8F2EC] text-[#1E5A3B]'
                                  : it.vote_result === 'rejete'
                                  ? 'bg-[#FDF2F2] text-[#A62A22]'
                                  : 'bg-[#ECE7DC] text-[#706B62]'
                              }`}
                            >
                              {it.vote_result === 'adopte'
                                ? `Adoptée (${it.votes_pour}P / ${it.votes_contre}C / ${it.votes_abstention}A)`
                                : it.vote_result === 'rejete'
                                ? 'Rejetée'
                                : 'En attente de scrutin'}
                            </span>
                          </div>
                          <p className="font-semibold text-[#171614] leading-snug">{it.title}</p>
                          <p className="text-[11px] text-[#706B62]">
                            Rapporteur : {it.rapporteur || 'À préciser'}
                          </p>
                          <p className="text-[11px] text-[#4D4942] leading-relaxed">
                            {it.summary_note || 'Synthèse à compléter avant signature.'}
                          </p>
                          <p className="text-[10px] text-[#945A14] pt-1 border-t border-[#DDD7CB]">
                            Contrôle humain : rapprocher les visas et le décompte exact avant arrêt du PV.
                          </p>
                        </article>
                      ))}
                    </div>
                  </div>

                  <details className="text-[11px] text-[#706B62]">
                    <summary className="cursor-pointer font-mono hover:text-[#171614]">
                      Voir la source Markdown brute prête à exporter
                    </summary>
                    <pre className="mt-2 p-3 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs font-mono text-[#171614] whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto">
                      {generatedPvDraft}
                    </pre>
                  </details>
                </div>
              );
            })()}
          </div>

          {/* Sceau d'intégrité SHA-256 eIDAS */}
          {!isPublicDemo && <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock size={15} className="text-[#171614]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
                  Sceau d'intégrité numérique du Procès-Verbal (eIDAS)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#706B62]">
                Norme AFNOR NF Z42-013
              </span>
            </div>

            <div className="bg-[#F4F1EA] border border-[#DDD7CB] p-3 rounded-[2px] font-mono text-xs text-[#171614] break-all select-all">
              {session.pv_hash || 'En attente de clôture'}
            </div>

            <p className="text-xs text-[#706B62] leading-relaxed">
              L’empreinte permet de comparer l’état du procès-verbal à la version archivée.
            </p>
          </div>}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ONGLET 4 : CALCULATEUR DÉLAIS CONSEIL MUNICIPAL (CGCT) */}
      {/* ========================================================================= */}
      {activeTab === 'delais' && (() => {
        let computed: ReturnType<typeof computeCouncilDeadlines> | null = null;
        let calcError = '';
        try {
          computed = computeCouncilDeadlines({
            sessionDate: calcDate,
            stratum: calcStratum,
            urgent: calcUrgent,
          });
        } catch (err: any) {
          calcError = err?.message || 'Date invalide.';
        }

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <section className="lg:col-span-5 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-5 space-y-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[2px] bg-[#F4F1EA] text-[#4D4942] border border-[#DDD7CB]">
                  Règle des jours francs · CGCT
                </span>
                <h2 className="text-base font-semibold text-[#171614] mt-2">
                  Calculateur des délais du conseil municipal
                </h2>
                <p className="text-xs text-[#4D4942] mt-1 leading-relaxed">
                  Les délais sont exprimés en <strong>jours francs</strong> : ni le jour d’envoi de la convocation, ni le jour de la séance ne sont comptés.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label htmlFor="cgct-calc-date" className="text-[11px] font-semibold text-[#171614] block">
                    Date de la séance
                  </label>
                  <input
                    id="cgct-calc-date"
                    type="date"
                    value={calcDate}
                    onChange={(e) => setCalcDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-xs font-mono text-[#171614]"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="cgct-calc-stratum" className="text-[11px] font-semibold text-[#171614] block">
                    Strate démographique de la commune
                  </label>
                  <select
                    id="cgct-calc-stratum"
                    value={calcStratum}
                    onChange={(e) => setCalcStratum(e.target.value as 'lt_3500' | 'gte_3500')}
                    className="w-full px-3 py-2 rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-xs text-[#171614]"
                  >
                    <option value="lt_3500">Moins de 3 500 habitants (3 jours francs)</option>
                    <option value="gte_3500">3 500 habitants et plus (5 jours francs)</option>
                  </select>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-[4px] bg-[#F4F1EA] border border-[#DDD7CB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calcUrgent}
                    onChange={(e) => setCalcUrgent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block text-xs text-[#171614]">Convocation en urgence</strong>
                    <span className="block text-[11px] text-[#4D4942] mt-0.5">
                      Délai abrégé par le maire, sans pouvoir descendre au-dessous d’un jour franc (L. 2121-11 / L. 2121-12).
                    </span>
                  </span>
                </label>
              </div>

              {calcError && (
                <p role="alert" className="text-xs text-[#A62A22] font-medium">
                  {calcError}
                </p>
              )}
            </section>

            <section className="lg:col-span-7 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-5 space-y-3" aria-live="polite">
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#DDD7CB] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#171614]">Vos échéances légales</h3>
                  {computed && (
                    <p className="text-xs text-[#706B62]">
                      Séance du <strong className="text-[#171614]">{computed.sessionHuman}</strong>
                    </p>
                  )}
                </div>
                <LegalCitationBadge
                  citation={LEGAL_CITATIONS[computed?.convocationArticle || 'cgct-l2121-12']}
                />
              </div>

              {computed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-[4px] bg-[#FFFFFF] border border-[#DDD7CB] border-l-4 border-l-[#171614] space-y-1.5">
                    <span className="text-[11px] text-[#706B62] block">Convocation envoyée au plus tard le</span>
                    <strong className="text-sm font-semibold text-[#171614] block">
                      {computed.convocationHuman}
                    </strong>
                    <p className="text-[11px] text-[#4D4942]">
                      {computed.clearDays} jour(s) franc(s) avant la séance ({computed.convocationIso}).
                    </p>
                  </div>

                  <div className="p-3.5 rounded-[4px] bg-[#FFFFFF] border border-[#DDD7CB] border-l-4 border-l-[#1E5A3B] space-y-1.5">
                    <span className="text-[11px] text-[#706B62] block">Note explicative de synthèse</span>
                    <strong className="text-sm font-semibold text-[#171614] block">
                      {computed.summaryNoteLabel}
                    </strong>
                    <div className="pt-0.5">
                      <LegalCitationBadge citation={LEGAL_CITATIONS['cgct-l2121-12']} />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[4px] bg-[#FFFFFF] border border-[#DDD7CB] border-l-4 border-l-[#945A14] space-y-1.5">
                    <span className="text-[11px] text-[#706B62] block">Liste des délibérations publiée avant le</span>
                    <strong className="text-sm font-semibold text-[#171614] block">
                      {computed.deliberationListHuman}
                    </strong>
                    <div className="pt-0.5">
                      <LegalCitationBadge citation={LEGAL_CITATIONS['cgct-l2121-25']} />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[4px] bg-[#FFFFFF] border border-[#DDD7CB] border-l-4 border-l-[#4D4942] space-y-1.5">
                    <span className="text-[11px] text-[#706B62] block">Arrêt du procès-verbal officiel</span>
                    <strong className="text-sm font-semibold text-[#171614] block">
                      {computed.pvRule}
                    </strong>
                    <div className="pt-0.5">
                      <LegalCitationBadge citation={LEGAL_CITATIONS['cgct-l2121-15']} />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[#DDD7CB] flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#706B62] flex-1 min-w-[200px]">
                  Vérifiez toujours le règlement intérieur du conseil municipal, qui peut prévoir un délai plus long mais jamais inférieur au minimum légal du CGCT.
                </p>
                {computed && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={async () => {
                      const article = computed.convocationArticle === 'cgct-l2121-12' ? 'L. 2121-12' : 'L. 2121-11';
                      const convocationText = [
                        `OBJET : Convocation au Conseil Municipal — Séance du ${computed.sessionHuman}`,
                        '',
                        `Madame, Monsieur le Conseiller municipal,`,
                        '',
                        `Conformément aux dispositions de l’article ${article} du Code général des collectivités territoriales (délai légal minimal de ${computed.clearDays} jour(s) franc(s), soit un envoi au plus tard le ${computed.convocationHuman}), j’ai l’honneur de vous convier à la prochaine séance du Conseil municipal qui se tiendra le ${computed.sessionHuman} à ${session.location || 'la Mairie'}.`,
                        '',
                        computed.summaryNoteRequired
                          ? 'Vous trouverez ci-joint l’ordre du jour ainsi que la note explicative de synthèse obligatoire pour chaque affaire soumise à délibération.'
                          : 'Vous trouverez ci-joint l’ordre du jour et les notes préparatoires correspondantes.',
                        '',
                        'La liste des délibérations examinées sera affichée et publiée en ligne au plus tard le ' + computed.deliberationListHuman + ' (art. L. 2121-25 CGCT).',
                        '',
                        'Le Maire,',
                      ].join('\n');
                      try {
                        await navigator.clipboard.writeText(convocationText);
                        toast.success('Modèle de convocation CGCT copié.');
                      } catch {
                        toast.error('Impossible de copier le modèle de convocation.');
                      }
                    }}
                    className="bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] text-xs shrink-0 cursor-pointer"
                  >
                    <Copy size={13} className="mr-1.5" aria-hidden="true" />
                    Copier la convocation type (CGCT)
                  </Button>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* Sheet de lecture latérale pour les délibérations */}
      {selectedItemForSheet && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/30 transition-opacity"
            onClick={() => setSelectedItemForSheet(null)}
            aria-hidden="true"
          />
          <div className="relative w-full sm:w-[680px] max-w-full bg-white h-full shadow-2xl flex flex-col z-50 animate-in slide-in-from-right duration-200 border-l border-[#E5E7EB]">
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4 shrink-0 bg-white">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#171614]">
                    {selectedItemForSheet.deliberation_ref}
                  </span>
                  <span className="text-stone-300">·</span>
                  <span className="text-xs text-stone-500 font-medium">
                    Ordre du jour n° {selectedItemForSheet.item_order}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#111827] font-serif leading-snug">
                  {selectedItemForSheet.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemForSheet(null)}
                className="p-1.5 rounded-md text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 overscroll-contain bg-white">
              <div className="max-w-[65ch] mx-auto space-y-4 font-serif text-[#111827] leading-[1.7] text-sm sm:text-base">
                <div className="text-center pb-3 border-b border-stone-200">
                  <p className="text-[10px] font-bold tracking-widest uppercase text-stone-500 font-sans">
                    RÉPUBLIQUE FRANÇAISE
                  </p>
                  <p className="text-xs font-bold text-stone-900 font-sans mt-0.5">
                    {state.organization||'Collectivité'}
                  </p>
                  <p className="text-[10px] text-stone-500 font-sans">
                    Conseil municipal · {formatDate(session.session_date,'Date à préciser',true)}
                  </p>
                </div>

                <div className="text-stone-600 text-xs italic leading-relaxed py-1 space-y-1">
                  <p>VU le Code Général des Collectivités Territoriales ;</p>
                  <p>VU le rapport de présentation de M./Mme {selectedItemForSheet.rapporteur} ;</p>
                  <p>VU l'avis préalable de la commission municipale compétente ;</p>
                </div>

                <div className="py-2 text-stone-900 leading-relaxed whitespace-pre-line border-t border-stone-100 pt-3">
                  <h4 className="font-sans font-bold text-xs uppercase tracking-wider text-stone-700 mb-2">
                    Note explicative de synthèse (art. L.2121-12 CGCT)
                  </h4>
                  {selectedItemForSheet.summary_note}
                </div>


              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#E5E7EB] bg-stone-50 flex items-center justify-between shrink-0">
              <span className="text-xs text-stone-500">
                Rapporteur : <strong className="text-stone-800">{selectedItemForSheet.rapporteur}</strong>
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedItemForSheet(null)}
                className="text-xs"
              >
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal d'ajout de point à l'ordre du jour */}
      {canWrite && isAddAgendaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#16379E]" />
                <h3 className="text-sm font-semibold text-[#171614]">
                  Ajouter un point à l'ordre du jour
                </h3>
              </div>
              <button
                onClick={() => setIsAddAgendaModalOpen(false)}
                className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#4D4942]">
                  Référence délibération <span className="text-[#A62A22]">*</span>
                </label>
                <input
                  type="text"
                  value={newDelibRef}
                  onChange={(e) => setNewDelibRef(e.target.value)}
                  placeholder="ex: DELIB-2026-036"
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs font-mono focus:outline-none focus:border-[#16379E]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#4D4942]">
                  Objet / Titre de la délibération <span className="text-[#A62A22]">*</span>
                </label>
                <input
                  type="text"
                  value={newDelibTitle}
                  onChange={(e) => setNewDelibTitle(e.target.value)}
                  placeholder="ex: Rénovation énergétique du restaurant scolaire..."
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs focus:outline-none focus:border-[#16379E]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#4D4942]">
                  Rapporteur (Élu municipal)
                </label>
                <input
                  value={newDelibRapporteur}
                  onChange={(event)=>setNewDelibRapporteur(event.target.value)}
                  maxLength={200}
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs focus:outline-none focus:border-[#16379E]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#4D4942]">
                  Note explicative de synthèse (art. L.2121-12 CGCT)
                </label>
                <textarea
                  rows={4}
                  value={newDelibNote}
                  onChange={(e) => setNewDelibNote(e.target.value)}
                  placeholder="Exposé des motifs et impact budgétaire ou juridique..."
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-xs font-serif focus:outline-none focus:border-[#16379E] resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#DDD7CB]">
                <Button
                  variant="outline"
                  onClick={() => setIsAddAgendaModalOpen(false)}
                  className="text-xs rounded-[4px] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC]"
                >
                  Annuler
                </Button>
                <Button
                  disabled={actionBusy || !newDelibRef.trim() || !newDelibTitle.trim()}
                  onClick={() => void handleAddAgendaItem()}
                  className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs rounded-[4px] font-medium"
                >
                  {actionBusy ? 'Ajout en cours…' : 'Inscrire à l’ordre du jour'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
