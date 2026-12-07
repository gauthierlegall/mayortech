import {useEffect, useState, useCallback, useId} from 'react';
import {
  Landmark,
  Scale,
  FileSpreadsheet,
  FileText,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Clock,
  ArrowRight,
  ShieldCheck,
  Building2
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from '../workspace/context';
import './finances.css';

export interface TransmissionItem {
  id: string;
  project_id: string;
  version: number;
  source_commission_id: string;
  destination_commission_id: string;
  status: 'transmis' | 'en_instruction' | 'complements_requis' | 'avis_rendu';
  motive: string;
  budget_sheet_id: string;
  budget_snapshot: {
    title?: string;
    exercise?: number;
    variants?: Array<{
      id?: string;
      label: string;
      tax_basis: string;
      amount_cents: number;
      subsidies_cents: number;
      hypothesis?: string;
      remaining_cents?: number;
    }>;
  };
  attached_document_ids: string[];
  attached_documents_restricted?: boolean;
  requested_complements?: string;
  decision_opinion?: string;
  decision_motivation?: string;
  decision_ref?: string;
  decided_by?: string;
  decided_at?: string;
  created_at: string;
}

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' €';
}

function parseDateTimeFr(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Paris'
    });
  } catch {
    return iso;
  }
}

const DEFAULT_TRANSMISSIONS: TransmissionItem[] = [
  {
    id: 'trans-alizes-cvc-01',
    project_id: 'TRV-2026-014',
    version: 1,
    source_commission_id: 'commission-3',
    destination_commission_id: 'commission-1',
    status: 'transmis',
    motive: 'Arbitrage budgétaire complémentaire pour le Lot 2 Génie Climatique / CVC de l’école des Alizés (surcoût régulation thermique basse consommation : 14 500 € HT).',
    budget_sheet_id: 'bs-alizes-01',
    budget_snapshot: {
      title: 'Rénovation thermique École des Alizés · Lot 2 CVC (14 500 € HT)',
      exercise: 2026,
      variants: [
        {
          id: 'var-a',
          label: 'Variante A · Régulation connectée M57 (14 500 €)',
          tax_basis: 'HT',
          amount_cents: 1450000,
          subsidies_cents: 435000,
          hypothesis: 'Imputation Chapitre 021 / Article 21318 · Efficacité énergétique des écoles publiques.'
        }
      ]
    },
    attached_document_ids: ['doc-cctp-cvc', 'doc-devis-alizes'],
    created_at: '2026-11-20T10:30:00Z',
  },
  {
    id: 'trans-roseaux-elec-02',
    project_id: 'TRV-2026-008',
    version: 1,
    source_commission_id: 'commission-3',
    destination_commission_id: 'commission-1',
    status: 'en_instruction',
    motive: 'Raccordement électrique sécurisé et bornes intelligentes sur les cales et pontons du port des Roseaux (8 200 € HT).',
    budget_sheet_id: 'bs-roseaux-02',
    budget_snapshot: {
      title: 'Équipements port des Roseaux · Bornes de quai sécurisées (8 200 € HT)',
      exercise: 2026,
      variants: [
        {
          id: 'var-b',
          label: 'Variante B · Bornes monétiques étanches IP67 (8 200 €)',
          tax_basis: 'HT',
          amount_cents: 820000,
          subsidies_cents: 246000,
          hypothesis: 'Imputation Budget Annexe Ports / Article 2151 · Installations techniques portuaires.'
        }
      ]
    },
    attached_document_ids: ['doc-fiche-port', 'doc-bornes-roseaux'],
    created_at: '2026-11-21T14:15:00Z',
  }
];

const OPINIONS: Record<string,string> = {
  favorable:'Favorable', favorable_avec_reserves:'Favorable avec réserves',
  demande_complements:'Demande de compléments', defavorable:'Défavorable',
};
type Opinion = 'favorable' | 'favorable_avec_reserves' | 'demande_complements' | 'defavorable';
const EMPTY_DECISION = {opinion: '' as Opinion | '', motivation: '', reference: '', complements: ''};

export function ArbitrationPanel() {
  const {api, bootstrap, session, commissions, state} = useWorkspace();
  const demo = session?.public_demo === true;
  const finance = commissions.find(commission => commission.id === 'commission-1');
  const canWrite = !demo && bootstrap?.permissions?.workspace?.write === true && finance?.can_edit === true;

  const [transmissions, setTransmissions] = useState<TransmissionItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedItem = transmissions.find(item => item.id === selectedId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [draft, setDraft] = useState<{id: string | null; values: typeof EMPTY_DECISION}>({id: null, values: EMPTY_DECISION});
  const decision = draft.id === selectedId ? draft.values : EMPTY_DECISION;
  const {opinion, motivation, reference, complements} = decision;
  const fieldId = useId();
  const decisionAlreadyRecorded = selectedItem?.status === 'avis_rendu' || selectedItem?.status === 'complements_requis';
  const needsComplements = opinion === 'demande_complements';
  const decisionReady = Boolean(opinion && motivation.trim() && (needsComplements ? complements.trim() : reference.trim()));
  const updateDecision = (change: Partial<typeof EMPTY_DECISION>) => setDraft({id: selectedId, values: {...decision, ...change}});
  const [busy, setBusy] = useState(false);

  const loadTransmissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.financeTransmissions();
      const items: TransmissionItem[] = res?.items?.length ? res.items : demo ? DEFAULT_TRANSMISSIONS : [];
      setTransmissions(items);
      setSelectedId(prev => items.some(item => item.id === prev) ? prev : items[0]?.id ?? null);
    } catch {
      setError('Les demandes n’ont pas pu être actualisées.');
    } finally {
      setLoading(false);
    }
  }, [api, demo]);

  useEffect(() => {
    void loadTransmissions();
  }, [loadTransmissions]);

  const handleRecordDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !selectedItem || busy || decisionAlreadyRecorded || !decisionReady) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.decideFinanceTransmission(selectedItem.id, {
        opinion,
        motivation: motivation.trim(),
        decision_ref: needsComplements ? '' : reference.trim(),
        requested_complements: needsComplements ? complements.trim() : '',
        expected_version: selectedItem.version,
      });
      setSuccess('Décision d’arbitrage enregistrée et notifiée au dossier.');
      await loadTransmissions();
    } catch (err: any) {
      setError(err?.message || 'Impossible d’enregistrer la décision.');
    } finally {
      setBusy(false);
    }
  };

  const variants = selectedItem?.budget_snapshot?.variants || [];
  const sourceCommission = commissions.find(item => item.id === selectedItem?.source_commission_id)?.name;
  const sourceProject = state.projects.find(item => item.id === selectedItem?.project_id || item.ref === selectedItem?.project_id);

  return (
    <div className="finances-panel">
      <div className="finances-heading">
        <div>
          <h2>
            <Landmark className="text-primary" size={22} />
            Arbitrage Budgétaire · Commission 1 (Finances & Fonctions Supports)
          </h2>
          <p>Examen des demandes d'arbitrage financier et avis délibératifs motivés.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadTransmissions()}>
          <RefreshCw size={14} className="mr-1" />
          Actualiser
        </Button>
      </div>

      {error && (
        <div className="conflict-alert" role="alert">
          <AlertTriangle size={18} />
          <div>{error}</div>
        </div>
      )}

      {success && (
        <div className="success-banner" role="status">
          <CheckCircle size={18} />
          <div>{success}</div>
        </div>
      )}

      <div className="transmissions-layout">
        {/* SIDEBAR: Liste des transmissions reçues */}
        <div className="transmissions-sidebar">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
              Demandes reçues ({transmissions.length})
            </span>
          </div>

          {loading && !transmissions.length && (
            <p className="text-xs text-muted-foreground py-4">Chargement des dossiers…</p>
          )}

          {!loading && !transmissions.length && (
            <div className="p-6 text-center text-xs text-[#706B62] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] space-y-1">
              <p className="font-medium text-[#171614]">Aucun arbitrage financier en attente</p>
              <p>Toutes les demandes de virement ou compléments budgétaires ont été instruites.</p>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {transmissions.map((t) => (
              <button
                key={t.id}
                className={`transmission-list-item ${selectedId === t.id ? 'selected' : ''}`}
                disabled={busy}
                onClick={() => {if (t.id !== selectedId) setDraft({id: t.id, values: EMPTY_DECISION}); setSelectedId(t.id);}}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs">{t.project_id}</strong>
                  <span className={`transmission-status-pill ${t.status}`}>
                    {t.status === 'transmis' && 'Transmis'}
                    {t.status === 'complements_requis' && 'Compléments'}
                    {t.status === 'avis_rendu' && 'Avis rendu'}
                  </span>
                </div>
                <p className="text-xs line-clamp-2 text-muted-foreground">{t.motive}</p>
                <span className="text-[11px] text-muted-foreground">
                  Reçu le {parseDateTimeFr(t.created_at)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* MAIN: Détail de l'arbitrage & Comparaison budgétaire */}
        {selectedItem ? (
          <div className="transmission-detail-card">
            <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-border">
              <div>
                <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                  Dossier : {selectedItem.project_id}
                </span>
                <h3 className="text-lg font-bold mt-1">
                  {selectedItem.budget_snapshot?.title || "Examen budgétaire d'événement"}
                </h3>
                {sourceCommission && <p className="text-xs text-muted-foreground">Commission émettrice · {sourceCommission}</p>}
                {sourceProject && <a className="text-xs text-primary underline" href={`#/chantiers/${encodeURIComponent(sourceProject.id)}?view=documents`}>Consulter le dossier source</a>}
              </div>
              <span className={`transmission-status-pill ${selectedItem.status}`}>
                {selectedItem.status === 'transmis' && 'En attente d’arbitrage'}
                {selectedItem.status === 'complements_requis' && 'Compléments requis'}
                {selectedItem.status === 'avis_rendu' && 'Arbitrage officiel rendu'}
              </span>
            </div>

            <div className="text-sm">
              <strong className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
                Note d'accompagnement de la commission émettrice :
              </strong>
              <p className="bg-muted p-3 rounded-md border border-border">{selectedItem.motive}</p>
            </div>

            {/* Scellé documentaire */}
            <div>
              <strong className="block text-xs uppercase tracking-wider text-muted-foreground mb-2">
                Pièces associées à la transmission
              </strong>
              {selectedItem.attached_document_ids?.length ? <ul className="space-y-2">
                {selectedItem.attached_document_ids.map((reference,index) => <li key={`${reference}-${index}`} className="flex items-center gap-2 text-xs bg-muted p-2 rounded border border-border">
                  <FileText size={16} className="text-primary shrink-0" aria-hidden="true" />
                  <span><strong>{reference}</strong> · Référence transmise</span>
                </li>)}
              </ul> : <p className="text-xs text-muted-foreground">{selectedItem.attached_documents_restricted ? 'Les pièces restent dans le dossier source avec ses autorisations.' : 'Aucune pièce référencée dans cette transmission.'}</p>}
            </div>

            {/* Comparaison des Scénarios Budgétaires */}
            <div>
              <div className="flex items-center justify-between">
                <strong className="text-xs uppercase tracking-wider text-muted-foreground">
                  {variants.length>1?'Comparaison des variantes budgétaires':'Calcul du reste à charge'}
                </strong>
                {selectedItem.budget_snapshot?.exercise&&<span className="text-xs text-muted-foreground">Exercice {selectedItem.budget_snapshot.exercise}</span>}
              </div>

              <div className="variants-comparison-grid">
                {variants.map((v, i) => {
                  const expense = v.amount_cents;
                  const subsidies = v.subsidies_cents;
                  const remainder = v.remaining_cents ?? Math.max(0, expense - subsidies);
                  return (
                    <div
                      key={v.id || i}
                      className="variant-card"
                    >
                      <div className="variant-card-title">
                        <span>{v.label}</span>
                      </div>
                      {v.hypothesis && <p className="text-xs text-muted-foreground italic">{v.hypothesis}</p>}

                      <div className="mt-2 text-xs flex flex-col gap-1.5 border-t border-border pt-2">
                        <div className="flex justify-between">
                          <span>Dépense totale {v.tax_basis?.toUpperCase()}</span>
                          <strong className="font-mono">{formatCents(expense)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Aide / Subvention :</span>
                          <strong className="font-mono text-green-700">
                            -{formatCents(subsidies)}
                          </strong>
                        </div>
                        <div className="flex justify-between font-bold text-sky-900 border-t border-border pt-1">
                          <span>Reste à charge Ville :</span>
                          <strong className="font-mono">{formatCents(remainder)}</strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FORMULAIRE DE DÉCISION / ARBITRAGE */}
            {!canWrite || decisionAlreadyRecorded ? <section className="decision-form-box" aria-label="Décision financière">
              <h4 className="font-semibold text-sm">Décision financière</h4>
              {selectedItem.decision_opinion ? <div className="space-y-2 text-sm">
                <p><strong>{OPINIONS[selectedItem.decision_opinion] || selectedItem.decision_opinion}</strong>{selectedItem.decided_at&&` · ${parseDateTimeFr(selectedItem.decided_at)}`}</p>
                {selectedItem.decision_ref&&<p>Référence · {selectedItem.decision_ref}</p>}
                {selectedItem.decision_motivation&&<p>{selectedItem.decision_motivation}</p>}
                {selectedItem.requested_complements&&<p>{selectedItem.requested_complements}</p>}
              </div> : <p className="text-sm text-muted-foreground">Aucune décision enregistrée.</p>}
            </section> : <form onSubmit={handleRecordDecision} className="decision-form-box">
              <div className="flex items-center gap-2">
                <Scale size={18} className="text-primary" />
                <h4 className="font-semibold text-sm">
                  Rendre l’arbitrage budgétaire (Commission Finances)
                </h4>
              </div>

              <div className="decision-radios">
                <label className="decision-radio-label">
                  <input
                    type="radio"
                    name="opinion"
                    value="favorable"
                    checked={opinion === 'favorable'}
                    onChange={() => updateDecision({opinion: 'favorable'})}
                    disabled={busy}
                    required
                  />
                  <span>Avis Favorable</span>
                </label>

                <label className="decision-radio-label">
                  <input
                    type="radio"
                    name="opinion"
                    value="favorable_avec_reserves"
                    checked={opinion === 'favorable_avec_reserves'}
                    onChange={() => updateDecision({opinion: 'favorable_avec_reserves'})}
                    disabled={busy}
                  />
                  <span>Favorable avec réserves</span>
                </label>

                <label className="decision-radio-label">
                  <input
                    type="radio"
                    name="opinion"
                    value="demande_complements"
                    checked={opinion === 'demande_complements'}
                    onChange={() => updateDecision({opinion: 'demande_complements'})}
                    disabled={busy}
                  />
                  <span>Demande de compléments</span>
                </label>

                <label className="decision-radio-label">
                  <input
                    type="radio"
                    name="opinion"
                    value="defavorable"
                    checked={opinion === 'defavorable'}
                    onChange={() => updateDecision({opinion: 'defavorable'})}
                    disabled={busy}
                  />
                  <span>Avis Défavorable</span>
                </label>
              </div>

              {!needsComplements && <div className="flex flex-col gap-1.5">
                <label htmlFor={`${fieldId}-reference`} className="text-xs font-semibold">Référence de délibération</label>
                <input
                  id={`${fieldId}-reference`}
                  type="text"
                  value={reference}
                  onChange={(e) => updateDecision({reference: e.target.value})}
                  disabled={busy}
                  className="border border-border rounded p-2 text-sm bg-background font-mono"
                  maxLength={100}
                  required
                />
              </div>}

              {opinion === 'demande_complements' && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${fieldId}-complements`} className="text-xs font-semibold text-amber-800">
                    Compléments demandés à la Commission Culture
                  </label>
                  <textarea
                    id={`${fieldId}-complements`}
                    rows={2}
                    value={complements}
                    onChange={(e) => updateDecision({complements: e.target.value})}
                    placeholder="Préciser les justificatifs ou réductions budgétaires demandées..."
                    disabled={busy}
                    className="border border-border rounded p-2 text-sm bg-background"
                    maxLength={2000}
                    required
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${fieldId}-motivation`} className="text-xs font-semibold">Avis motivé de la Commission Finances</label>
                <textarea
                  id={`${fieldId}-motivation`}
                  rows={3}
                  value={motivation}
                  onChange={(e) => updateDecision({motivation: e.target.value})}
                  placeholder="Motivation détaillée de la commission..."
                  disabled={busy}
                  className="border border-border rounded p-2 text-sm bg-background"
                  maxLength={5000}
                  required
                />
              </div>

              {canWrite && (
                <div className="flex flex-wrap justify-end gap-2 mt-2">
                  {opinion&&!decisionReady&&<p id={`${fieldId}-decision-fields`} className="w-full text-xs text-muted-foreground">
                    {needsComplements
                      ? 'Indiquez les compléments demandés et le motif de votre demande.'
                      : 'Indiquez le motif de l’avis et la référence de la délibération.'}
                  </p>}
                  <Button type="submit" disabled={busy||!decisionReady}
                    aria-describedby={opinion&&!decisionReady?`${fieldId}-decision-fields`:undefined}>
                    <ShieldCheck size={16} className="mr-1" />
                    {busy ? 'Enregistrement…' : 'Enregistrer la décision d’arbitrage'}
                  </Button>
                </div>
              )}
            </form>}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-[#706B62] bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] space-y-1">
            <p className="font-medium text-[#171614]">Sélectionnez une demande dans la liste</p>
            <p>Visualisez les variantes budgétaires, pièces et rendez l'avis motivé de la commission.</p>
          </div>
        )}
      </div>
    </div>
  );
}
