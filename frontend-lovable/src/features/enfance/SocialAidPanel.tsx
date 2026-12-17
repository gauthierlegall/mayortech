import React, {useState, useEffect} from 'react';
import {
  HeartHandshake,
  ShieldAlert,
  Plus,
  CheckCircle,
  AlertCircle,
  FileText,
  Euro,
  Scale,
  Calendar,
  Check,
  Calculator
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import {useWorkspace} from '../workspace/context';
import {usesMunicipalExamples} from '../workspace/workspace-presentation.mjs';
import {CANTEEN_BRACKETS_INFO, getBracketForQF} from './SchoolCampaignPanel';
import './school.css';

export interface SocialAidRecord {
  id: string;
  project_id?: string;
  aid_type: string;
  confidential_ref: string;
  amount_cents: number;
  commission_decision: 'accorde' | 'refuse' | 'ajourne';
  deliberation_ref: string;
  notes: string;
  created_at: string;
}

export function SocialAidPanel({projectId}: {projectId: string}) {
  const {api, bootstrap, session} = useWorkspace();
  const isExample = usesMunicipalExamples(session);
  const canWrite = session?.public_demo !== true && bootstrap?.permissions?.workspace?.write === true;

  const [records, setRecords] = useState<SocialAidRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [aidType, setAidType] = useState('secours_urgence');
  const [confRef, setConfRef] = useState(isExample ? 'CCAS-DEMO-2027-' : '');
  const [amountEuros, setAmountEuros] = useState(150);
  const [decision, setDecision] = useState<'accorde' | 'refuse' | 'ajourne'>('accorde');
  const [delibRef, setDelibRef] = useState(isExample ? 'DELIB-CCAS-2027-01' : '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Quick simulator
  const [quickQF, setQuickQF] = useState(480);

  useEffect(() => {
    let alive = true;
    async function loadAids() {
      try {
        setLoading(true);
        const res = await (api as any).projectSocialAid(projectId);
        if (!alive) return;
        setRecords(res?.items || []);
      } catch (err: any) {
        if (alive) setError(err.message || 'Impossible de charger le registre des aides.');
      } finally {
        if (alive) setLoading(false);
      }
    }
    loadAids();
    return () => {
      alive = false;
    };
  }, [api, projectId]);

  async function handleCreateAid() {
    try {
      setSubmitting(true);
      setError('');
      const created = await (api as any).createProjectSocialAid(projectId, {
        aid_type: aidType,
        confidential_ref: confRef,
        amount_cents: Math.round(amountEuros * 100),
        commission_decision: decision,
        deliberation_ref: delibRef,
        notes: notes,
      });
      setRecords(prev => [created, ...prev]);
      setSuccess(`Aide ${confRef} enregistrée avec décision : ${decision.toUpperCase()}.`);
      setDialogOpen(false);
      setNotes('');
    } catch (err: any) {
      setError(err.message || 'Échec de l’enregistrement de l’aide.');
    } finally {
      setSubmitting(false);
    }
  }

  const bracket = getBracketForQF(quickQF);
  const bracketInfo = CANTEEN_BRACKETS_INFO[bracket];

  return (
    <div className="space-y-4 font-sans text-[#171614]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DDD7CB]">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl text-[#171614] font-normal tracking-tight">
            Action Sociale & CCAS
          </h2>
          <p className="text-xs text-[#706B62] mt-0.5">
            Interventions de solidarité et secours d’urgence sous contrôle de la Commission 2 · Keravel-sur-Rive
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canWrite && (
            <Button
              size="sm"
              onClick={() => setDialogOpen(true)}
              className="bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] text-xs font-medium h-8 rounded-[4px] cursor-pointer"
            >
              <Plus size={14} className="mr-1" />
              Nouvelle demande d’aide
            </Button>
          )}
        </div>
      </div>

      {/* Confidentiality Warning */}
      <div className="p-3 bg-[#FAF3E7] border border-[#945A14]/30 text-[#945A14] rounded-[4px] text-xs flex items-start gap-2.5">
        <ShieldAlert className="text-[#945A14] shrink-0 mt-0.5" size={16} />
        <div>
          <strong>Données sociales confidentielles :</strong> Ce registre fait l’objet d’une stricte traçabilité
          auprès du CCAS de Keravel-sur-Rive. Les identifiants nominatifs sont pseudonymisés conformément au secret professionnel.
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[#FAF3E7] border border-[#945A14]/30 text-[#945A14] rounded-[4px] text-xs flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3 bg-[#E8F2EC] border border-[#1E5A3B]/30 text-[#1E5A3B] rounded-[4px] text-xs flex items-center gap-2">
          <CheckCircle size={15} />
          <span>{success}</span>
        </div>
      )}

      {/* Social Aid Applications List */}
      <div className="border border-[#DDD7CB] rounded-[4px] bg-[#FCFBF8] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDD7CB] flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
            Aides communales et secours d’urgence enregistrés ({records.length})
          </h3>
          <span className="font-mono text-xs text-[#706B62]">Dossier CCAS</span>
        </div>

        {records.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#706B62]">
            Aucun enregistrement d’aide sociale pour ce dossier. Cliquez sur "Nouvelle demande d’aide" pour enregistrer une décision.
          </div>
        ) : (
          <div className="divide-y divide-[#DDD7CB]">
            {records.map(r => (
              <div key={r.id} className="p-4 hover:bg-[#ECE7DC] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-[#171614]">{r.confidential_ref}</span>
                    <span className="font-mono text-[10px] text-[#4D4942] border border-[#BFB7A8] px-1.5 py-0.5 rounded-[2px] uppercase">
                      {r.aid_type.replace('_', ' ')}
                    </span>
                    <span className={`font-medium ${r.commission_decision === 'accorde' ? 'text-[#1E5A3B]' : r.commission_decision === 'refuse' ? 'text-[#A62A22]' : 'text-[#945A14]'}`}>
                      {r.commission_decision === 'accorde' ? '✓ Accordé' : r.commission_decision === 'refuse' ? '✗ Refusé' : '· Ajourné'}
                    </span>
                  </div>
                  {r.deliberation_ref && (
                    <div className="text-[11px] text-[#706B62]">
                      Délibération : <strong className="font-mono text-[#171614]">{r.deliberation_ref}</strong>
                    </div>
                  )}
                  {r.notes && <p className="text-[#706B62]">{r.notes}</p>}
                </div>
                <div className="font-mono text-base font-bold text-[#171614] shrink-0 text-right">
                  {(r.amount_cents / 100).toFixed(2)} €
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Simulator Mini-Card (folded to keep CCAS view focused) */}
      <details className="border border-[#DDD7CB] bg-[#FCFBF8] rounded-[4px] px-4 py-3">
        <summary className="text-xs font-semibold text-[#4D4942] hover:text-[#171614] cursor-pointer">
          Vérificateur rapide d’éligibilité cantine (QF CAF)
        </summary>
        <div className="pt-3 mt-3 border-t border-[#DDD7CB] flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="quick-qf" className="text-xs font-medium text-[#706B62] shrink-0">
              QF foyer (€) :
            </label>
            <input
              id="quick-qf"
              type="number"
              min="0"
              value={quickQF}
              onChange={e => setQuickQF(Math.max(0, parseInt(e.target.value || '0', 10)))}
              className="h-8 w-28 text-xs font-mono bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 text-[#171614]"
            />
          </div>
          <div className="flex items-center gap-3 text-xs flex-wrap">
            <span className="font-mono text-[10px] text-[#4D4942] border border-[#BFB7A8] px-2 py-1 rounded-[2px] uppercase">
              {bracketInfo.label}
            </span>
            <span className="text-[#1E5A3B] font-medium">{bracketInfo.subsidy}</span>
            <span className="font-mono font-bold text-[#171614]">Reste à charge : {bracketInfo.rate}</span>
          </div>
        </div>
      </details>

      {/* Dialog: Create Aid */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Enregistrer une décision d’aide sociale CCAS</DialogTitle>
          <DialogDescription>
            Traçabilité formelle de l’attribution d’aide votée en séance de commission.
          </DialogDescription>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-semibold block mb-1">Type d’aide :</label>
              <select
                className="w-full p-2 border rounded text-sm bg-white"
                value={aidType}
                onChange={e => setAidType(e.target.value)}
              >
                <option value="secours_urgence">Secours d'urgence</option>
                <option value="aide_energie">Aide énergie / chauffage</option>
                <option value="aide_alimentaire">Aide alimentaire</option>
                <option value="aide_periscolaire">Aide aux activités périscolaires & sorties</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Identifiant confidentiel :</label>
              <input
                type="text"
                className="w-full p-2 border rounded font-mono text-sm"
                value={confRef}
                onChange={e => setConfRef(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Montant (€) :</label>
              <input
                type="number"
                min="0"
                step="5"
                className="w-full p-2 border rounded text-sm"
                value={amountEuros}
                onChange={e => setAmountEuros(Math.max(0, parseFloat(e.target.value || '0')))}
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Décision de la commission :</label>
              <select
                className="w-full p-2 border rounded text-sm bg-white"
                value={decision}
                onChange={e => setDecision(e.target.value as any)}
              >
                <option value="accorde">Accordé (favorable)</option>
                <option value="refuse">Refusé</option>
                <option value="ajourne">Ajourné (demande d'éléments complémentaires)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Référence de délibération :</label>
              <input
                type="text"
                className="w-full p-2 border rounded font-mono text-sm"
                value={delibRef}
                onChange={e => setDelibRef(e.target.value)}
                placeholder="DELIB-CCAS-2027-01"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Observations / Motif :</label>
              <textarea
                className="w-full p-2 border rounded text-sm h-16"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Ex : Prise en charge exceptionnelle sur fonds de solidarité communale."
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                Annuler
              </Button>
              <Button onClick={handleCreateAid} disabled={submitting || !confRef} className="bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8]">
                <Plus size={15} className="mr-1" />
                {submitting ? 'Enregistrement…' : 'Enregistrer la décision'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
