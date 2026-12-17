import {useEffect, useState, useCallback, useId, useRef, type FormEvent} from 'react';
import {
  CalendarDays,
  Building2,
  FileSpreadsheet,
  Send,
  AlertTriangle,
  CheckCircle,
  Circle,
  Download,
  Plus,
  Trash2,
  Clock,
  Landmark,
  Scale,
  RefreshCw
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter} from '@/components/ui/dialog';
import {useWorkspace} from '../workspace/context';
import {useOrganizationModules} from '../workspace/organization-modules-context';
import {workspaceOrganizationName} from '../workspace/workspace-presentation.mjs';
import './culture.css';

export interface Room {
  id: string;
  name: string;
  capacity?: number;
}

export interface Reservation {
  id: string;
  project_id: string;
  room_id?: string;
  resource_id?: string;
  room_name?: string;
  resource_name?: string;
  start_time: string;
  end_time: string;
  status: string;
  notes?: string;
}

export interface BudgetVariant {
  id: string;
  label: string;
  tax_basis: 'ttc' | 'ht' | string;
  amount_cents: number;
  subsidies_cents: number;
  hypothesis: string;
}

export interface BudgetSheet {
  id: string;
  project_id: string;
  version: number;
  title: string;
  exercise: number;
  status: string;
  variants: BudgetVariant[];
}

export interface FinanceTransmission {
  id: string;
  project_id: string;
  version: number;
  status: 'transmis' | 'en_instruction' | 'complements_requis' | 'avis_rendu';
  motive: string;
  budget_snapshot: {
    title?: string;
    exercise?: number;
    variants?: BudgetVariant[];
  };
  attached_document_ids: string[];
  requested_complements?: string;
  decision_opinion?: string;
  decision_motivation?: string;
  decision_ref?: string;
  decided_by?: string;
  decided_at?: string;
  created_at: string;
}

interface EventDetails {
  association_name: string;
  expected_attendance: number;
  location_name: string;
  checklist: { id?: string; label: string; done?: boolean }[];
}

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' €';
}

function enteredCents(value: FormDataEntryValue | null): number {
  if (typeof value !== 'string' || value === '') return NaN;
  return Math.round(Number(value) * 100);
}

function enteredVariant(form: FormData, index: number, previous?: BudgetVariant) {
  const label = String(form.get(`label-${index}`) ?? '').trim();
  const taxBasis = form.get(`tax_basis-${index}`);
  const amountCents = enteredCents(form.get(`amount-${index}`));
  const subsidiesCents = enteredCents(form.get(`subsidies-${index}`));
  if (!label || (taxBasis !== 'ttc' && taxBasis !== 'ht') ||
      !Number.isSafeInteger(amountCents) || amountCents < 0 ||
      !Number.isSafeInteger(subsidiesCents) || subsidiesCents < 0) return null;
  return {
    id: previous?.id ?? `var-${index}`, label, tax_basis: taxBasis,
    amount_cents: amountCents, subsidies_cents: subsidiesCents,
    ...(previous?.hypothesis ? {hypothesis: previous.hypothesis} : {}),
  };
}

function BudgetVariantFields({fieldId, index, legend, previous}: {fieldId: string; index: number; legend: string; previous?: BudgetVariant}) {
  const prefix = `${fieldId}-budget-${index}`;
  return <fieldset id={prefix} className="grid gap-3 border-t border-border pt-3">
    <legend className="pr-2 text-sm font-medium">{legend}</legend>
    <div className="reservation-field">
      <label htmlFor={`${prefix}-label`}>Nom de la variante</label>
      <input id={`${prefix}-label`} name={`label-${index}`} type="text" required maxLength={100} defaultValue={previous?.label} />
    </div>
    <div className="reservation-field">
      <label htmlFor={`${prefix}-tax`}>Base fiscale</label>
      <select id={`${prefix}-tax`} name={`tax_basis-${index}`} required defaultValue={previous?.tax_basis.toLowerCase() ?? ""}>
        <option value="" disabled>Choisir HT ou TTC</option>
        <option value="ht">HT</option>
        <option value="ttc">TTC</option>
      </select>
    </div>
    <div className="reservation-form-grid">
      <div className="reservation-field">
        <label htmlFor={`${prefix}-amount`}>Dépenses prévues (€)</label>
        <input id={`${prefix}-amount`} name={`amount-${index}`} type="number" inputMode="decimal" required min={0} step="0.01" defaultValue={previous ? previous.amount_cents / 100 : undefined} />
      </div>
      <div className="reservation-field">
        <label htmlFor={`${prefix}-subsidies`}>Subventions prévues (€)</label>
        <input id={`${prefix}-subsidies`} name={`subsidies-${index}`} type="number" inputMode="decimal" required min={0} step="0.01" defaultValue={previous ? previous.subsidies_cents / 100 : undefined} />
      </div>
    </div>
  </fieldset>;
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

function toParisIso(dateStr: string, timeStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hour, min] = timeStr.split(':').map(Number);
    const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, min, 0));
    const parisParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).formatToParts(utcGuess);
    const getPart = (t: string) => Number(parisParts.find(p => p.type === t)?.value || 0);
    const pUtcMillis = Date.UTC(getPart('year'), getPart('month') - 1, getPart('day'), getPart('hour') % 24, getPart('minute'), 0);
    const offsetMin = Math.round((pUtcMillis - utcGuess.getTime()) / 60000);
    const sign = offsetMin >= 0 ? '+' : '-';
    const absMin = Math.abs(offsetMin);
    const offsetStr = `${sign}${String(Math.floor(absMin / 60)).padStart(2, '0')}:${String(absMin % 60).padStart(2, '0')}`;
    return `${dateStr}T${timeStr}:00${offsetStr}`;
  } catch {
    return `${dateStr}T${timeStr}:00+01:00`;
  }
}

export function CulturePanel({projectId, canWrite}: {projectId: string; canWrite: boolean}) {
  const {api, session, state} = useWorkspace();
  const {organization} = useOrganizationModules();
  const organizationName = workspaceOrganizationName(session, state.organization, organization);
  const fieldId = useId();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [roomsUnavailable, setRoomsUnavailable] = useState(false);
  const [reservationsUnavailable, setReservationsUnavailable] = useState(false);
  const [eventDetails, setEventDetails] = useState<EventDetails | null>(null);
  const [budgetSheet, setBudgetSheet] = useState<BudgetSheet | null>(null);
  const [budgetUnavailable, setBudgetUnavailable] = useState(false);
  const [transmission, setTransmission] = useState<FinanceTransmission | null>(null);
  const decisionAuthor = state.members.find(member => member.id === transmission?.decided_by)?.name || 'la Commission Finances';
  const [transmissionUnavailable, setTransmissionUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const canReserve = canWrite && !loading && !roomsUnavailable && !reservationsUnavailable;
  const complementsRequired = transmission?.status === 'complements_requis';
  const budgetToRevise = complementsRequired ? budgetSheet : null;
  const canSaveBudget = canWrite && !loading && !budgetUnavailable && (!budgetSheet || Boolean(budgetToRevise && !transmissionUnavailable));
  const canTransmit = canWrite && !loading && !transmissionUnavailable &&
    budgetSheet?.status === 'draft' && (!transmission || complementsRequired);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Reservation form state
  const [selectedRoom, setSelectedRoom] = useState('');
  const [resDate, setResDate] = useState('');
  const [resStart, setResStart] = useState('15:00');
  const [resEnd, setResEnd] = useState('18:00');
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const [activeVariantIndex, setActiveVariantIndex] = useState(0);
  const [creatingBudget, setCreatingBudget] = useState(false);
  const [includeSecondVariant, setIncludeSecondVariant] = useState(false);
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetError, setBudgetError] = useState('');
  const budgetInFlight = useRef(false);
  const createBudgetButton = useRef<HTMLButtonElement>(null);
  const budgetHeading = useRef<HTMLHeadingElement>(null);

  // Transmission dialog
  const [transmitting, setTransmitting] = useState(false);
  const [transMotive, setTransMotive] = useState('');
  const [cancelReservationId, setCancelReservationId] = useState<string | null>(null);
  const [cancellingReservation, setCancellingReservation] = useState(false);
  const [transmissionSaving, setTransmissionSaving] = useState(false);
  const [transmissionError, setTransmissionError] = useState('');
  const transmissionInFlight = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [roomsRes, resRes, eventRes, budgetRes, transRes] = await Promise.allSettled([
        api.cultureRooms(),
        api.projectReservations(projectId),
        api.eventDetails(projectId),
        api.budgetSheet(projectId),
        api.projectTransmission(projectId)
      ]);

      const loadedRooms = roomsRes.status === 'fulfilled' && Array.isArray(roomsRes.value?.items) ? roomsRes.value.items : null;
      const loadedReservations = resRes.status === 'fulfilled' && Array.isArray(resRes.value?.items) ? resRes.value.items : null;
      setRooms(loadedRooms ?? []);
      setRoomsUnavailable(loadedRooms === null);
      setReservations(loadedReservations ?? []);
      setReservationsUnavailable(loadedReservations === null);
      if (eventRes.status === 'fulfilled' && eventRes.value) {
        setEventDetails(eventRes.value);
      }
      setBudgetUnavailable(budgetRes.status === 'rejected');
      setBudgetSheet(budgetRes.status === 'fulfilled' ? budgetRes.value?.sheet ?? null : null);
      setTransmissionUnavailable(transRes.status === 'rejected');
      setTransmission(transRes.status === 'fulfilled' ? transRes.value?.transmission ?? null : null);
    } catch (e: any) {
      setError(e?.message || 'Erreur lors du chargement des données culture.');
    } finally {
      setLoading(false);
    }
  }, [api, projectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live anti-conflict interval check
  useEffect(() => {
    if (!resDate || !resStart || !resEnd || !selectedRoom) {
      setConflictWarning(null);
      return;
    }
    // Europe/Paris local timezone aware calculations
    const reqStart = new Date(toParisIso(resDate, resStart)).getTime();
    const reqEnd = new Date(toParisIso(resDate, resEnd)).getTime();

    if (isNaN(reqStart) || isNaN(reqEnd) || reqStart >= reqEnd) {
      setConflictWarning(null);
      return;
    }

    const conflict = reservations.find((r) => {
      const rRoom = r.room_id || r.resource_id;
      if (rRoom !== selectedRoom || r.status === 'cancelled') return false;
      const exStart = new Date(r.start_time).getTime();
      const exEnd = new Date(r.end_time).getTime();
      // semi-open interval conflict: max(s1, s2) < min(e1, e2)
      return Math.max(reqStart, exStart) < Math.min(reqEnd, exEnd);
    });

    if (conflict) {
      const roomName = rooms.find((r) => r.id === selectedRoom)?.name || selectedRoom;
      setConflictWarning(
        `Conflit d'intervalle : La salle ${roomName} est déjà réservée de ${parseDateTimeFr(
          conflict.start_time
        )} à ${parseDateTimeFr(conflict.end_time)}.`
      );
    } else {
      setConflictWarning(null);
    }
  }, [selectedRoom, resDate, resStart, resEnd, reservations, rooms]);

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canReserve) return;
    setError('');
    setSuccess('');
    try {
      const roomObj = rooms.find((r) => r.id === selectedRoom);
      const startIso = toParisIso(resDate, resStart);
      const endIso = toParisIso(resDate, resEnd);

      await api.createReservation(projectId, {
        resource_id: selectedRoom,
        resource_name: roomObj?.name || selectedRoom,
        start_time: startIso,
        end_time: endIso,
        status: 'confirmed'
      });

      setSuccess('Créneau réservé avec succès.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la réservation de salle.');
    }
  };

  const handleCancelReservation = async (reservationId: string) => {
    if (!canWrite || cancellingReservation) return;
    setCancellingReservation(true);
    try {
      await api.cancelReservation(projectId, reservationId);
      setCancelReservationId(null);
      setSuccess('Réservation annulée.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Impossible d’annuler la réservation.');
    } finally {
      setCancellingReservation(false);
    }
  };

  const handleSaveBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSaveBudget || budgetInFlight.current) return;

    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const exercise = Number(form.get('exercise'));
    const variants = budgetToRevise
      ? budgetToRevise.variants.map((variant, index) => enteredVariant(form, index + 1, variant))
      : Array.from({length: includeSecondVariant ? 2 : 1}, (_, index) => enteredVariant(form, index + 1));
    if (!title || !Number.isInteger(exercise) || exercise < 2020 || exercise > 2050 ||
        !variants.length || variants.some(variant => !variant)) {
      setBudgetError('Vérifiez le titre, l’exercice, la variante et les montants.');
      return;
    }

    budgetInFlight.current = true;
    setBudgetSaving(true);
    setBudgetError('');
    try {
      const {sheet} = await api.saveBudgetSheet(projectId, {
        title,
        exercise,
        variants,
        status: 'draft',
        ...(budgetToRevise ? {expected_version: budgetToRevise.version} : {}),
      });
      setBudgetSheet(sheet);
      setActiveVariantIndex(0);
      setCreatingBudget(false);
      setSuccess('Brouillon budgétaire enregistré.');
    } catch (failure) {
      setBudgetError(failure instanceof Error ? failure.message : 'Le brouillon n’a pas pu être enregistré.');
    } finally {
      budgetInFlight.current = false;
      setBudgetSaving(false);
    }
  };

  const handleTransmitToFinance = async () => {
    if (!canTransmit || !budgetSheet || transmissionInFlight.current || !transMotive.trim()) return;
    transmissionInFlight.current = true;
    setTransmissionSaving(true);
    setTransmissionError('');
    try {
      setError('');
      await api.transmitForFinance(projectId, {
        motive: transMotive.trim(),
        source_commission_id: 'commission-4',
        destination_commission_id: 'commission-1',
        expected_budget_version: budgetSheet.version,
      });
      setTransmitting(false);
      setTransMotive('');
      setSuccess('Dossier transmis avec succès pour arbitrage financier.');
      await loadData();
    } catch (failure) {
      setTransmissionError(failure instanceof Error ? failure.message : 'Échec de la transmission financière.');
    } finally {
      transmissionInFlight.current = false;
      setTransmissionSaving(false);
    }
  };

  if (loading && !budgetSheet && !reservations.length) {
    return (
      <div className="culture-panel">
        <p role="status">Chargement du module Culture & Événements…</p>
      </div>
    );
  }

  const activeVariant = budgetSheet?.variants?.[activeVariantIndex] || budgetSheet?.variants?.[0];
  const checklist = Array.isArray(eventDetails?.checklist)
    ? eventDetails.checklist.filter(item => typeof item?.label === 'string' && item.label.trim() !== '')
    : [];

  return (
    <div className="culture-panel">
      <div className="culture-heading">
        <div>
          <h2>
            <Building2 className="text-[#171614]" size={22} />
            Culture, Sport & Événementiel
          </h2>
          <p>Réservations de salles municipales, fiches budgétaires et circuit d'arbitrage financier.</p>
        </div>
      </div>

      {error && (
        <div className="conflict-alert justify-between" role="alert">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} />
            <div>{error}</div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw size={14} className="mr-1" />
            Réessayer
          </Button>
        </div>
      )}

      {success && (
        <div className="success-banner" role="status">
          <CheckCircle size={18} />
          <div>{success}</div>
        </div>
      )}

      {/* Circuit d'arbitrage Finances Status Banner */}
      {transmissionUnavailable && (
        <div className="conflict-alert justify-between" role="alert">
          <span>Le suivi de la transmission n’a pas pu être chargé.</span>
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw size={14} className="mr-1" />
            Réessayer
          </Button>
        </div>
      )}
      {transmission && (
        <div className="transmission-card">
          <div className="flex items-center justify-between gap-4 flex-wrap pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Landmark size={20} className="text-primary" />
              <strong>Circuit Finances · {organizationName}</strong>
              <span className={`transmission-status-pill ${transmission.status}`}>
                {transmission.status === 'transmis' && 'Transmis · En attente d’arbitrage'}
                {transmission.status === 'complements_requis' && 'Compléments requis par Finances'}
                {transmission.status === 'avis_rendu' && 'Arbitrage rendu'}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Transmis le {parseDateTimeFr(transmission.created_at)}
            </span>
          </div>

          <div className="mt-3 text-sm flex flex-col gap-2">
            <p>
              <strong>Motif d'envoi :</strong> {transmission.motive}
            </p>

            {transmission.status === 'complements_requis' && (
              <div className="conflict-alert mt-2">
                <AlertTriangle size={16} />
                <div>
                  <strong>Demande de compléments formulée par Finances :</strong>
                  <p>{transmission.requested_complements || 'Veuillez réviser les devis et montants.'}</p>
                </div>
              </div>
            )}

            {transmission.status === 'avis_rendu' && (
              <div className="success-banner mt-2 flex flex-col items-start gap-1">
                <div className="flex items-center gap-2">
                  <Scale size={16} />
                  <span>
                    Avis officiel :{' '}
                    <span className={`opinion-badge ${transmission.decision_opinion}`}>
                      {transmission.decision_opinion}
                    </span>
                  </span>
                  {transmission.decision_ref && (
                    <span className="font-semibold text-xs bg-white px-2 py-0.5 rounded border border-green-300">
                      Réf : {transmission.decision_ref}
                    </span>
                  )}
                </div>
                {transmission.decision_motivation && (
                  <p className="text-xs mt-1">
                    <strong>Motivation :</strong> {transmission.decision_motivation}
                  </p>
                )}
                {transmission.decided_at && (
                  <span className="text-[11px] text-muted-foreground mt-1">
                    Décidé par {decisionAuthor} le {parseDateTimeFr(transmission.decided_at)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="culture-bento-grid">
        {/* BENTO CARD 1: Salles Municipales & Anti-conflit */}
        <div className="culture-card">
          <div className="culture-card-header">
            <h3>
              <CalendarDays size={18} />
              Créneaux des salles municipales
            </h3>
          </div>

          {roomsUnavailable && canWrite && (
            <div className="conflict-alert justify-between" role="alert">
              <span>La liste des salles n’a pas pu être chargée.</span>
              <Button variant="outline" size="sm" onClick={() => void loadData()}>
                <RefreshCw size={14} className="mr-1" />
                Réessayer
              </Button>
            </div>
          )}

          {canReserve && conflictWarning && (
            <div className="conflict-alert" role="alert">
              <AlertTriangle size={16} />
              <div>{conflictWarning}</div>
            </div>
          )}

          {canReserve && <form onSubmit={handleCreateReservation} className="flex flex-col gap-3">
            <div className="reservation-field">
              <label htmlFor="room-select">Salle demandée</label>
              <select
                id="room-select"
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                required
              >
                <option value="">Choisir une salle</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name.replace(/^Salle de l[’'](?=Salle\s)/, '')} {room.capacity ? `(${room.capacity} pers.)` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="reservation-form-grid">
              <div className="reservation-field">
                <label htmlFor="res-date">Date</label>
                <input
                  id="res-date"
                  type="date"
                  value={resDate}
                  onChange={(e) => setResDate(e.target.value)}
                  disabled={!canWrite}
                  required
                />
              </div>

              <div className="reservation-field">
                <label>Horaires (Paris)</label>
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    aria-label="Heure de début"
                    value={resStart}
                    onChange={(e) => setResStart(e.target.value)}
                    disabled={!canWrite}
                    required
                  />
                  <span>à</span>
                  <input
                    type="time"
                    aria-label="Heure de fin"
                    value={resEnd}
                    onChange={(e) => setResEnd(e.target.value)}
                    disabled={!canWrite}
                    required
                  />
                </div>
              </div>
            </div>

            <Button type="submit" disabled={!canWrite || Boolean(conflictWarning)} className="mt-2">
              <Clock size={15} className="mr-1" />
              Réserver le créneau
            </Button>
          </form>}

          {reservationsUnavailable ? (
            <div className="conflict-alert justify-between" role="alert">
              <span>Les créneaux réservés n’ont pas pu être chargés.</span>
              <Button variant="outline" size="sm" onClick={() => void loadData()}>
                <RefreshCw size={14} className="mr-1" />
                Réessayer
              </Button>
            </div>
          ) : <div className="mt-2">
            <strong className="text-xs text-muted-foreground uppercase tracking-wider">
              Créneaux enregistrés pour ce dossier ({reservations.length})
            </strong>
            <div className="reservations-list">
              {reservations.map((res) => (
                <div key={res.id} className="reservation-item">
                  <div className="reservation-item-info">
                    <strong>{res.room_name || res.resource_name || res.room_id}</strong>
                    <span>
                      {parseDateTimeFr(res.start_time)} → {parseDateTimeFr(res.end_time)}
                    </span>
                  </div>
                  {canWrite && res.status !== 'cancelled' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Annuler la réservation ${res.room_name || res.resource_name || res.room_id || ''}`.trim()}
                      onClick={() => setCancelReservationId(res.id)}
                      title="Annuler ce créneau"
                    >
                      <Trash2 size={14} className="text-[#A62A22]" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
              {!reservations.length && (
                <p className="text-xs text-muted-foreground">Aucun créneau enregistré dans le registre des salles. <a className="text-primary underline" href={`#/chantiers/${encodeURIComponent(projectId)}`}>Consulter la situation du dossier</a></p>
              )}
            </div>
          </div>}
        </div>

        {/* BENTO CARD 2: Manifestation & Logistique */}
        <div className="culture-card">
          <div className="culture-card-header">
            <h3>
              <Building2 size={18} />
              Détails Manifestation & Association
            </h3>
            <span className="text-xs text-muted-foreground">Fiche organisateur</span>
          </div>

          <div className="flex flex-col gap-3 text-sm">
            <div className="reservation-field">
              <label htmlFor={`${fieldId}-association`}>Association organisatrice</label>
              <input
                id={`${fieldId}-association`}
                type="text"
                value={eventDetails?.association_name?.trim() || 'Non renseigné'}
                readOnly
                className="bg-muted"
              />
            </div>

            <div className="reservation-form-grid">
              <div className="reservation-field">
                <label htmlFor={`${fieldId}-attendance`}>Affluence attendue</label>
                <input
                  id={`${fieldId}-attendance`}
                  type="text"
                  value={eventDetails?.expected_attendance ? `${eventDetails.expected_attendance} personnes` : 'Non renseigné'}
                  readOnly
                  className="bg-muted"
                />
              </div>

              <div className="reservation-field">
                <label htmlFor={`${fieldId}-location`}>Lieu principal</label>
                <input
                  id={`${fieldId}-location`}
                  type="text"
                  value={eventDetails?.location_name?.trim() || 'Non renseigné'}
                  readOnly
                  className="bg-muted"
                />
              </div>
            </div>

            <div className="mt-2">
              <strong className="text-xs text-muted-foreground uppercase tracking-wider block mb-2">
                Contrôles techniques et sécurité
              </strong>
              {checklist.length ? <ul className="flex flex-col gap-1.5 text-xs">
                {checklist.map((item, index) => <li key={item.id ?? index} className="flex flex-wrap items-center gap-2">
                  {item.done === true
                    ? <CheckCircle size={14} className="text-green-600" aria-hidden="true" />
                    : <Circle size={14} className="text-muted-foreground" aria-hidden="true" />}
                  <span>{item.label}</span>
                  <span className="text-muted-foreground">{item.done === true ? 'Confirmé' : 'À vérifier'}</span>
                </li>)}
              </ul> : <p className="text-xs text-muted-foreground">Aucun contrôle enregistré.</p>}
            </div>
          </div>
        </div>

        {/* BENTO CARD 3: Fiche Budgétaire Multi-variantes (Full Width) */}
        <div className="culture-card full-width">
          <div className="culture-card-header">
            <div className="flex items-center gap-3">
              <FileSpreadsheet size={20} className="text-primary" />
              <div>
                <h3 ref={budgetHeading} tabIndex={-1} className="m-0">Fiche Budgétaire Prévisionnelle</h3>
                {budgetSheet && <span className="text-xs text-muted-foreground">Exercice {budgetSheet.exercise}</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {budgetSheet && (
                <a
                  href={`/api/v1/projects/${encodeURIComponent(projectId)}/budget/export.csv`}
                  download={`budget-${projectId}.csv`}
                  className="text-xs text-[#4D4942] hover:text-[#171614] underline-offset-2 hover:underline inline-flex items-center gap-1 px-2 py-1"
                >
                  <Download size={14} aria-hidden="true" />
                  Export CSV
                </a>
              )}

              {canSaveBudget && (
                <Button ref={createBudgetButton} size="sm" variant={budgetToRevise ? 'outline' : 'default'} onClick={() => {setBudgetError(''); setIncludeSecondVariant(false); setCreatingBudget(true);}}>
                  <Plus size={14} className="mr-1" />
                  {budgetToRevise ? 'Réviser le budget' : 'Créer un budget'}
                </Button>
              )}

              {canTransmit && (
                <Button size="sm" onClick={() => {setTransmissionError(''); setTransmitting(true);}}>
                  <Send size={14} className="mr-1" />
                  {complementsRequired ? 'Retransmettre pour arbitrage Finances' : 'Transmettre pour arbitrage Finances'}
                </Button>
              )}
            </div>
          </div>

          {budgetSheet?.variants?.length ? (
            <div>
              {/* Variant Tabs */}
              <div className="variant-tabs">
                {budgetSheet.variants.map((v, idx) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={activeVariantIndex === idx}
                    className={`variant-tab-btn ${activeVariantIndex === idx ? 'active' : ''}`}
                    onClick={() => setActiveVariantIndex(idx)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              {activeVariant && (
                <div className="mt-3">
                  {activeVariant.hypothesis && <p className="text-xs text-muted-foreground">{activeVariant.hypothesis}</p>}
                  <dl className="budget-totals-bento">
                    <div className="budget-metric">
                      <dt>Dépenses prévues ({activeVariant.tax_basis.toUpperCase()})</dt>
                      <dd>{formatCents(activeVariant.amount_cents)}</dd>
                    </div>
                    <div className="budget-metric">
                      <dt>Subventions prévues</dt>
                      <dd>{formatCents(activeVariant.subsidies_cents)}</dd>
                    </div>
                    <div className="budget-metric highlight">
                      <dt>Reste à charge communal</dt>
                      <dd>{formatCents(Math.max(0, activeVariant.amount_cents - activeVariant.subsidies_cents))}</dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 text-center text-sm text-muted-foreground">
              {budgetUnavailable ? (
                <div className="conflict-alert justify-between text-left" role="alert">
                  <span>Le budget n’a pas pu être chargé.</span>
                  <Button variant="outline" size="sm" onClick={() => void loadData()}>
                    <RefreshCw size={14} className="mr-1" />
                    Réessayer
                  </Button>
                </div>
              ) : <p>Aucune fiche budgétaire active sur ce dossier.</p>}
            </div>
          )}
        </div>
      </div>

      {canWrite && <Dialog open={creatingBudget} onOpenChange={open => {if (!budgetInFlight.current) setCreatingBudget(open);}}>
        <DialogContent className="max-h-[90vh] overflow-y-auto" onCloseAutoFocus={event => {
          event.preventDefault();
          (createBudgetButton.current || budgetHeading.current)?.focus();
        }}>
          <DialogTitle>{budgetToRevise ? 'Réviser le budget' : 'Créer un budget'}</DialogTitle>
          <DialogDescription>Renseignez les montants prévisionnels de votre événement.</DialogDescription>
          <form onSubmit={handleSaveBudget}>
            <fieldset disabled={budgetSaving} className="grid gap-3">
              <div className="reservation-field">
                <label htmlFor={`${fieldId}-budget-title`}>Titre</label>
                <input id={`${fieldId}-budget-title`} name="title" type="text" required maxLength={200} defaultValue={budgetToRevise?.title} />
              </div>
              <div className="reservation-field">
                <label htmlFor={`${fieldId}-budget-exercise`}>Exercice</label>
                <input id={`${fieldId}-budget-exercise`} name="exercise" type="number" required min={2020} max={2050}
                  defaultValue={budgetToRevise?.exercise ?? new Intl.DateTimeFormat('fr-FR',{year:'numeric',timeZone:'Europe/Paris'}).format(new Date())} />
              </div>
              {budgetToRevise ? budgetToRevise.variants.map((variant, index) =>
                <BudgetVariantFields key={variant.id} fieldId={fieldId} index={index + 1} legend={['Première variante','Deuxième variante'][index] ?? `Variante ${index + 1}`} previous={variant} />
              ) : <>
                <BudgetVariantFields fieldId={fieldId} index={1} legend="Première variante" />
                {includeSecondVariant && <BudgetVariantFields fieldId={fieldId} index={2} legend="Deuxième variante" />}
                <label className="flex items-center gap-2 text-xs text-[#4D4942] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSecondVariant}
                    aria-controls={includeSecondVariant ? `${fieldId}-budget-2` : undefined}
                    onChange={(e) => {
                      const next = e.target.checked;
                      if (next) requestAnimationFrame(() => document.getElementById(`${fieldId}-budget-2-label`)?.focus());
                      setIncludeSecondVariant(next);
                    }}
                  />
                  <span>Comparer avec une deuxième variante budgétaire</span>
                </label>
              </>}
              {budgetError && <p role="alert">{budgetError}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreatingBudget(false)}>Annuler</Button>
                <Button type="submit">{budgetSaving ? 'Enregistrement…' : 'Enregistrer le brouillon'}</Button>
              </div>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>}

      {/* Dialog Transmission Finances */}
      <Dialog open={transmitting} onOpenChange={open => {if (!transmissionInFlight.current) setTransmitting(open);}}>
        <DialogContent>
          <DialogTitle>Transmettre à la Commission Finances</DialogTitle>
          <DialogDescription>
            La commission Finances reçoit la fiche budgétaire complète, avec toutes ses variantes, et le motif de la demande.
          </DialogDescription>
          <form onSubmit={event => {event.preventDefault(); void handleTransmitToFinance();}} className="flex flex-col gap-4 mt-3">
            <div className="reservation-field">
              <label htmlFor={`${fieldId}-trans-motive`}>Note explicative d'arbitrage</label>
              <textarea
                id={`${fieldId}-trans-motive`}
                rows={3}
                value={transMotive}
                onChange={(e) => setTransMotive(e.target.value)}
                placeholder="Explication du besoin budgétaire..."
                maxLength={5000}
                required
              />
            </div>

            {transmissionError && <p role="alert">{transmissionError}</p>}
            <div className="flex justify-end gap-2 mt-2">
              <Button type="button" variant="outline" disabled={transmissionSaving} onClick={() => setTransmitting(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={transmissionSaving}>
                <Send size={14} className="mr-1" />
                Confirmer la transmission
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Confirmation Annulation Réservation */}
      <Dialog open={Boolean(cancelReservationId)} onOpenChange={open => { if (!open && !cancellingReservation) setCancelReservationId(null); }}>
        <DialogContent>
          <DialogTitle>Annuler cette réservation ?</DialogTitle>
          <DialogDescription>
            Le créneau sera libéré dans le planning des salles municipales.
          </DialogDescription>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={cancellingReservation} onClick={() => setCancelReservationId(null)}>
              Conserver
            </Button>
            <Button type="button" variant="destructive" disabled={cancellingReservation || !cancelReservationId} onClick={() => { if (cancelReservationId) void handleCancelReservation(cancelReservationId); }}>
              {cancellingReservation ? 'Annulation…' : 'Confirmer l’annulation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
