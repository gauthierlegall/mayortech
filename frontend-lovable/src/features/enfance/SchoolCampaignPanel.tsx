import React, {useState, useEffect} from 'react';
import {
  GraduationCap,
  Calendar,
  RotateCw,
  Plus,
  Calculator,
  CheckCircle,
  Clock,
  Check,
  AlertCircle,
  School,
  FileCheck,
  Bell
} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {useWorkspace} from '../workspace/context';
import {usesMunicipalExamples,workspaceOrganizationName} from '../workspace/workspace-presentation.mjs';
import './school.css';

export interface SocialCampaign {
  id: string;
  campaign_type: string;
  title: string;
  school_year: string;
  start_date: string;
  end_date: string;
  status: string;
  config: Record<string, any>;
  created_at: string;
}

export interface CampaignDossier {
  id: string;
  campaign_id: string;
  family_ref: string;
  beneficiary_name: string;
  child_name: string;
  school_name: string;
  quotient_familial: number;
  rate_bracket: string;
  status: string;
  details: Record<string, any>;
  created_at: string;
}

export interface SocialReminder {
  id: string;
  campaign_id?: string;
  title: string;
  due_date: string;
  reminder_type: string;
  is_dismissed: boolean;
  created_at: string;
}

export const CANTEEN_BRACKETS_INFO: Record<string, {label: string; rate: string; subsidy: string; css: string}> = {
  T1: {label: 'Tranche 1 (QF ≤ 450 €) - Tarif solidaire', rate: '1,00 €', subsidy: 'Commune : 3,95 €', css: 't1'},
  T2: {label: 'Tranche 2 (451 € à 750 €)', rate: '2,15 €', subsidy: 'Commune : 2,80 €', css: 't2'},
  T3: {label: 'Tranche 3 (751 € à 1 100 €)', rate: '3,20 €', subsidy: 'Commune : 1,75 €', css: 't3'},
  T4: {label: 'Tranche 4 (1 101 € à 1 600 €)', rate: '4,10 €', subsidy: 'Commune : 0,85 €', css: 't4'},
  T5: {label: 'Tranche 5 (> 1 600 €) - Tarif plein', rate: '4,95 €', subsidy: 'Sans subvention', css: 't5'},
};

export function getBracketForQF(qf: number): string {
  if (qf <= 450) return 'T1';
  if (qf <= 750) return 'T2';
  if (qf <= 1100) return 'T3';
  if (qf <= 1600) return 'T4';
  return 'T5';
}

export const DEFAULT_CAMPAIGN: SocialCampaign = {
  id: 'camp-scolaire-2026-2027',
  campaign_type: 'rentree_scolaire',
  title: 'Rentrée Scolaire & Périscolaire',
  school_year: '2026-2027',
  start_date: '01/05/2026',
  end_date: '30/06/2027',
  status: 'active',
  config: {},
  created_at: '2026-05-01T08:00:00Z',
};

export const DEFAULT_DOSSIERS: CampaignDossier[] = [
  {
    id: 'DOS-DEMO-001',
    campaign_id: 'camp-scolaire-2026-2027',
    family_ref: 'FAM-DEMO-019',
    beneficiary_name: 'Zoé MIREL',
    child_name: 'Noé MIREL',
    school_name: 'École des Alizés (Élémentaire)',
    quotient_familial: 410,
    rate_bracket: 'T1',
    status: 'valide',
    details: {},
    created_at: '2026-05-12T10:15:00Z',
  },
  {
    id: 'DOS-DEMO-002',
    campaign_id: 'camp-scolaire-2026-2027',
    family_ref: 'FAM-DEMO-044',
    beneficiary_name: 'Sacha et Clara VAREC',
    child_name: 'Lina VAREC',
    school_name: 'École Jean Rostand (Maternelle)',
    quotient_familial: 680,
    rate_bracket: 'T2',
    status: 'reconduit',
    details: {},
    created_at: '2026-05-18T14:30:00Z',
  },
  {
    id: 'DOS-DEMO-003',
    campaign_id: 'camp-scolaire-2026-2027',
    family_ref: 'FAM-DEMO-088',
    beneficiary_name: 'Lucien SORVAL',
    child_name: 'Ilan SORVAL',
    school_name: 'École des Alizés (Élémentaire)',
    quotient_familial: 920,
    rate_bracket: 'T3',
    status: 'valide',
    details: {},
    created_at: '2026-06-02T09:00:00Z',
  },
  {
    id: 'DOS-DEMO-004',
    campaign_id: 'camp-scolaire-2026-2027',
    family_ref: 'FAM-DEMO-112',
    beneficiary_name: 'Lila TREVEL',
    child_name: 'Maya TREVEL',
    school_name: 'École Saint-Pierre',
    quotient_familial: 1350,
    rate_bracket: 'T4',
    status: 'en_instruction',
    details: {},
    created_at: '2026-06-15T11:45:00Z',
  },
];

export function SchoolCampaignPanel() {
  const {api, bootstrap, session, state} = useWorkspace();
  const demo = usesMunicipalExamples(session);
  const organizationName = workspaceOrganizationName(session,state.organization);
  const canWrite = session?.public_demo !== true && bootstrap?.permissions?.workspace?.write === true;

  const [campaigns, setCampaigns] = useState<SocialCampaign[]>(demo ? [DEFAULT_CAMPAIGN] : []);
  const [selectedCampaign, setSelectedCampaign] = useState<SocialCampaign | null>(demo ? DEFAULT_CAMPAIGN : null);
  const [dossiers, setDossiers] = useState<CampaignDossier[]>(demo ? DEFAULT_DOSSIERS : []);
  const [reminders, setReminders] = useState<SocialReminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Simulator state
  const [simQF, setSimQF] = useState<number>(550);
  const [simOpen, setSimOpen] = useState(false);

  // Renewal dialog state
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewYear, setRenewYear] = useState('2027-2028');
  const [carryDossiers, setCarryDossiers] = useState(true);
  const [carryReminders, setCarryReminders] = useState(true);
  const [renewing, setRenewing] = useState(false);

  // New dossier dialog state
  const [newDossierOpen, setNewDossierOpen] = useState(false);
  const [dFamilyRef, setDFamilyRef] = useState('');
  const [dBeneficiary, setDBeneficiary] = useState('');
  const [dChild, setDChild] = useState('');
  const [dSchool, setDSchool] = useState('École des Alizés');
  const [dQf, setDQf] = useState<number>(450);
  const [creatingDossier, setCreatingDossier] = useState(false);

  // Load campaigns
  useEffect(() => {
    let alive = true;
    async function loadData() {
      try {
        const res = await (api as any).socialCampaigns({campaign_type: 'rentree_scolaire'});
        if (!alive) return;
        const list = res?.items || [];
        if (list.length > 0) {
          setCampaigns(list);
          setSelectedCampaign(list[0]);
        }
      } catch {
        if (alive && !demo) setError('Les campagnes n’ont pas pu être chargées.');
      }
    }
    loadData();
    return () => {
      alive = false;
    };
  }, [api,demo]);

  // Load dossiers & reminders for selected campaign
  useEffect(() => {
    if (!selectedCampaign || selectedCampaign.id === DEFAULT_CAMPAIGN.id) return;
    const camp = selectedCampaign;
    let alive = true;
    setDossiers([]);
    setReminders([]);
    async function loadDetails() {
      try {
        const [dosRes, remRes] = await Promise.all([
          (api as any).campaignDossiers(camp.id),
          (api as any).socialReminders({campaign_id: camp.id}),
        ]);
        if (!alive) return;
        if (Array.isArray(dosRes?.items)) setDossiers(dosRes.items);
        setReminders(remRes?.items || []);
      } catch (err: any) {
        if (alive) setError(err.message || 'Erreur lors du chargement des détails.');
      }
    }
    loadDetails();
    return () => {
      alive = false;
    };
  }, [api, selectedCampaign]);

  // Handle renewal
  async function handleRenewal() {
    if (!selectedCampaign) return;
    try {
      setRenewing(true);
      setError('');
      const res = await (api as any).renewSocialCampaign(selectedCampaign.id, {
        target_school_year: renewYear,
        carry_over_dossiers: carryDossiers,
        carry_over_reminders: carryReminders,
      });
      const newCamp = res?.target_campaign;
      if (newCamp) {
        setCampaigns(prev => [newCamp, ...prev]);
        setSelectedCampaign(newCamp);
      }
      setSuccess(`Campagne reconduite avec succès pour ${renewYear} (${res.dossiers_renewed_count} dossiers, ${res.reminders_carried_count} rappels).`);
      setRenewOpen(false);
    } catch (err: any) {
      setError(err.message || 'Échec de la reconduction.');
    } finally {
      setRenewing(false);
    }
  }

  // Handle new dossier creation
  async function handleCreateDossier() {
    if (!selectedCampaign) return;
    try {
      setCreatingDossier(true);
      setError('');
      const created = await (api as any).createCampaignDossier(selectedCampaign.id, {
        family_ref: dFamilyRef,
        beneficiary_name: dBeneficiary,
        child_name: dChild,
        school_name: dSchool,
        quotient_familial: dQf,
        details: {canteen_registered: true},
      });
      setDossiers(prev => [created, ...prev]);
      setSuccess(`Dossier famille ${dFamilyRef} enregistré en Tranche ${created.rate_bracket}.`);
      setNewDossierOpen(false);
      setDBeneficiary('');
      setDChild('');
    } catch (err: any) {
      setError(err.message || 'Échec de la création du dossier.');
    } finally {
      setCreatingDossier(false);
    }
  }

  // Handle dismiss reminder
  async function handleDismissReminder(reminderId: string) {
    try {
      await (api as any).dismissSocialReminder(reminderId);
      setReminders(prev => prev.filter(r => r.id !== reminderId));
    } catch (err: any) {
      setError(err.message || 'Impossible d’acquitter le rappel.');
    }
  }

  const currentBracket = getBracketForQF(simQF);
  const currentBracketInfo = CANTEEN_BRACKETS_INFO[currentBracket];

  return (
    <div className="space-y-4 font-sans text-[#171614]">
      {/* Cantine Simulator Sheet */}
      <Sheet open={simOpen} onOpenChange={setSimOpen}>
        <SheetContent side="right" className="bg-[#FCFBF8] border-l border-[#DDD7CB] text-[#171614] sm:max-w-md p-6 space-y-5">
          <SheetHeader className="text-left space-y-1">
            <SheetTitle className="font-serif text-lg font-normal text-[#171614]">
              Simulateur Tarification Cantine
            </SheetTitle>
            <SheetDescription className="text-xs text-[#706B62]">
              Barème solidaire et subventions du conseil municipal.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label htmlFor="sim-qf-input" className="block text-xs font-medium text-[#706B62] mb-1.5">
                Quotient Familial CAF (€) :
              </label>
              <input
                id="sim-qf-input"
                type="number"
                min="0"
                max="9999"
                step="10"
                value={simQF}
                onChange={e => setSimQF(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="w-full p-2.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] text-sm font-mono text-[#171614] focus:outline-none focus:border-[#171614]"
              />
              <span className="text-[11px] text-[#706B62] mt-1 block">Ex : 380 € (T1), 600 € (T2), 1 250 € (T4)</span>
            </div>
            <div className="border border-[#DDD7CB] bg-[#F4F1EA] p-4 rounded-[4px] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#706B62]">Tranche tarifaire :</span>
                <span className="font-mono text-xs font-semibold text-[#171614]">{currentBracketInfo.label}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#706B62]">Prise en charge commune :</span>
                <span className="text-xs text-[#1E5A3B] font-medium">{currentBracketInfo.subsidy}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#DDD7CB]">
                <span className="text-xs font-semibold text-[#171614]">Prix du repas facturé :</span>
                <span className="font-mono text-xl font-bold text-[#171614]">{currentBracketInfo.rate}</span>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DDD7CB]">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl text-[#171614] font-normal tracking-tight">
            Campagne Scolaire & Périscolaire · {selectedCampaign?.school_year || '2026-2027'}
          </h2>
          <p className="text-xs text-[#706B62] mt-0.5">
            {selectedCampaign ? `${selectedCampaign.start_date} au ${selectedCampaign.end_date} · ${organizationName}` : organizationName}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {campaigns.length > 1 && (
            <select
              aria-label="Sélectionner la campagne"
              value={selectedCampaign?.id || ''}
              onChange={e => {
                const c = campaigns.find(x => x.id === e.target.value);
                if (c) setSelectedCampaign(c);
              }}
              className="h-8 text-xs bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 text-[#171614]"
            >
              {campaigns.map(c => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.school_year})
                </option>
              ))}
            </select>
          )}

          <details className="relative">
            <summary className="list-none inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium border border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] rounded-[4px] cursor-pointer">
              <Calculator size={13} className="text-[#706B62]" aria-hidden="true" />
              Outils ▾
            </summary>
            <div className="absolute right-0 top-full mt-1.5 z-20 min-w-[205px] rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] shadow-sm p-1 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setSimOpen(true);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs text-[#171614] hover:bg-[#ECE7DC] inline-flex items-center gap-2 cursor-pointer"
              >
                <Calculator size={13} className="text-[#706B62]" aria-hidden="true" />
                Simulateur cantine
              </button>
              {canWrite && selectedCampaign && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    const nextY = selectedCampaign.school_year === '2026-2027' ? '2027-2028' : '2028-2029';
                    setRenewYear(nextY);
                    setRenewOpen(true);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs text-[#171614] hover:bg-[#ECE7DC] inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCw size={13} className="text-[#706B62]" aria-hidden="true" />
                  Reconduire la campagne
                </button>
              )}
            </div>
          </details>

          {canWrite && selectedCampaign && (
            <Button
              size="sm"
              onClick={() => setNewDossierOpen(true)}
              className="bg-[#171614] hover:bg-[#33312E] text-[#FCFBF8] text-xs font-medium h-8 rounded-[4px] cursor-pointer"
            >
              <Plus size={14} className="mr-1" />
              Nouveau dossier famille
            </Button>
          )}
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

      {/* Jalonnement annuel - 1 seule ligne horizontale fine */}
      <div className="border border-[#DDD7CB] bg-[#FCFBF8] rounded-[4px] px-4 py-2 flex items-center justify-between text-xs overflow-x-auto gap-4">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[11px] font-semibold text-[#1E5A3B] bg-[#E8F2EC] px-1.5 py-0.5 rounded-[2px]">01 mai</span>
          <span className="text-[#171614] font-medium">Ouverture inscriptions</span>
          <Check size={12} className="text-[#1E5A3B]" />
        </div>
        <span className="text-[#DDD7CB]">·</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[11px] font-semibold text-[#945A14] bg-[#FAF3E7] px-1.5 py-0.5 rounded-[2px]">15 juil.</span>
          <span className="text-[#171614] font-medium">Clôture dossiers cantine & QF</span>
          <Clock size={12} className="text-[#945A14]" />
        </div>
        <span className="text-[#DDD7CB]">·</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[11px] font-semibold text-[#706B62] bg-[#F4F1EA] px-1.5 py-0.5 rounded-[2px]">28 juil.</span>
          <span className="text-[#706B62]">Arbitrage dérogations</span>
        </div>
        <span className="text-[#DDD7CB]">·</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[11px] font-semibold text-[#706B62] bg-[#F4F1EA] px-1.5 py-0.5 rounded-[2px]">02 sept.</span>
          <span className="text-[#706B62]">Rentrée des élèves</span>
        </div>
      </div>

      {/* Dossiers Table directly visible at top */}
      <div className="border border-[#DDD7CB] rounded-[4px] bg-[#FCFBF8] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDD7CB] flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#171614]">
            Dossiers d’inscriptions scolaires ({dossiers.length})
          </h3>
          <span className="font-mono text-xs text-[#706B62]">Année {selectedCampaign?.school_year || '2026-2027'}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F1EA] text-[#706B62] border-b border-[#DDD7CB] text-[10px] uppercase font-semibold tracking-wider">
              <tr>
                <th className="py-2.5 px-4 font-semibold">RÉF. FAMILLE</th>
                <th className="py-2.5 px-4 font-semibold">BÉNÉFICIAIRE / PARENT</th>
                <th className="py-2.5 px-4 font-semibold">ENFANT</th>
                <th className="py-2.5 px-4 font-semibold">ÉCOLE</th>
                <th className="py-2.5 px-4 font-semibold">QUOTIENT (CAF)</th>
                <th className="py-2.5 px-4 font-semibold">TRANCHE TARIF</th>
                <th className="py-2.5 px-4 font-semibold text-right">STATUT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD7CB]">
              {dossiers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-[#706B62]">
                    Aucun dossier inscrit dans cette campagne. Cliquez sur "Nouveau dossier famille" pour en ajouter un.
                  </td>
                </tr>
              ) : (
                dossiers.map(d => (
                  <tr key={d.id} className="hover:bg-[#ECE7DC] transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-[#171614]">{d.family_ref}</td>
                    <td className="py-3 px-4 font-medium text-[#171614]">{d.beneficiary_name}</td>
                    <td className="py-3 px-4 text-[#706B62]">{d.child_name || '—'}</td>
                    <td className="py-3 px-4 text-[#706B62]">{d.school_name || 'École des Alizés'}</td>
                    <td className="py-3 px-4 font-mono text-[#171614]">{d.quotient_familial} €</td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[10px] text-[#4D4942] border border-[#BFB7A8] px-1.5 py-0.5 rounded-[2px] uppercase">
                        {d.rate_bracket} · {CANTEEN_BRACKETS_INFO[d.rate_bracket]?.rate || 'Tarif plein'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-xs font-medium text-[#1E5A3B]">
                        {d.status === 'reconduit'
                          ? 'Reconduit'
                          : d.status === 'valide'
                          ? 'Validé'
                          : 'En instruction'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reminders Section */}
      {reminders.length > 0 && (
        <section className="reminders-section">
          <h3 className="text-base font-bold flex items-center gap-2 text-amber-700">
            <Bell size={18} />
            Rappels et échéances critiques ({reminders.length})
          </h3>
          <div className="reminders-list">
            {reminders.map(r => (
              <div key={r.id} className="reminder-item">
                <div className="reminder-info">
                  <strong>{r.title}</strong>
                  <small>Échéance : {r.due_date} · Type : {r.reminder_type}</small>
                </div>
                {canWrite && (
                  <Button size="sm" variant="ghost" onClick={() => handleDismissReminder(r.id)}>
                    <Check size={14} className="mr-1" />
                    Acquitter
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Dialog: Annual Campaign Renewal */}
      <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Reconduire la campagne pour l’année suivante</DialogTitle>
          <DialogDescription>
            Duplication intelligente des règles, des échéances (+1 an) et des dossiers actifs.
          </DialogDescription>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-semibold block mb-1">Année scolaire cible :</label>
              <input
                type="text"
                className="w-full p-2 border rounded font-mono"
                value={renewYear}
                onChange={e => setRenewYear(e.target.value)}
                placeholder="2027-2028"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="carry-dos"
                checked={carryDossiers}
                onChange={e => setCarryDossiers(e.target.checked)}
              />
              <label htmlFor="carry-dos" className="text-sm">
                Reconduire les dossiers valides (statut 'Reconduit')
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="carry-rem"
                checked={carryReminders}
                onChange={e => setCarryReminders(e.target.checked)}
              />
              <label htmlFor="carry-rem" className="text-sm">
                Décaler les échéances de rappel (+1 an)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setRenewOpen(false)}>
                Annuler
              </Button>
              <Button onClick={handleRenewal} disabled={renewing}>
                <RotateCw size={15} className={`mr-1 ${renewing ? 'animate-spin' : ''}`} />
                {renewing ? 'Reconduction en cours…' : 'Exécuter la reconduction'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: New Dossier */}
      <Dialog open={newDossierOpen} onOpenChange={setNewDossierOpen}>
        <DialogContent className="max-w-md">
          <DialogTitle>Nouveau dossier famille</DialogTitle>
          <DialogDescription>
            Inscription scolaire et calcul automatique du tarif de restauration municipale.
          </DialogDescription>
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-semibold block mb-1">Référence CAF / Famille :</label>
              <input
                type="text"
                className="w-full p-2 border rounded font-mono text-sm"
                value={dFamilyRef}
                onChange={e => setDFamilyRef(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Nom du responsable légal :</label>
              <input
                type="text"
                className="w-full p-2 border rounded text-sm"
                value={dBeneficiary}
                onChange={e => setDBeneficiary(e.target.value)}
                placeholder="Mme ou M. Dupont"
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Prénom de l’enfant :</label>
              <input
                type="text"
                className="w-full p-2 border rounded text-sm"
                value={dChild}
                onChange={e => setDChild(e.target.value)}
                placeholder="Yann"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Établissement scolaire :</label>
              <select
                className="w-full p-2 border rounded text-sm bg-white"
                value={dSchool}
                onChange={e => setDSchool(e.target.value)}
              >
                <option>École des Alizés</option>
                <option>École du Goëland</option>
                <option>École Saint-Pierre</option>
                <option>Collège Champ de la Rive</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Quotient Familial CAF (€) :</label>
              <input
                type="number"
                min="0"
                step="10"
                className="w-full p-2 border rounded text-sm"
                value={dQf}
                onChange={e => setDQf(Math.max(0, parseInt(e.target.value || '0', 10)))}
              />
              <div className="mt-2 p-2 bg-[#F4F1EA] border border-[#DDD7CB] rounded text-xs text-[#171614]">
                Tranche calculée : <strong>{getBracketForQF(dQf)}</strong> (Repas à{' '}
                {CANTEEN_BRACKETS_INFO[getBracketForQF(dQf)]?.rate})
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setNewDossierOpen(false)}>
                Annuler
              </Button>
              <Button onClick={handleCreateDossier} disabled={creatingDossier || !dBeneficiary}>
                <Plus size={15} className="mr-1" />
                {creatingDossier ? 'Enregistrement…' : 'Enregistrer le dossier'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
