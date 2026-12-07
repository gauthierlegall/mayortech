import React, { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  XCircle,
  FileText,
  Building2,
  ShieldCheck,
  Search,
  Filter,
  ExternalLink,
  ChevronRight,
  GitFork,
  ArrowLeft,
  Calendar,
  User,
  Paperclip,
  Eye,
  Check,
  Hash,
  Plus,
  Cpu,
  Smartphone,
  CheckSquare,
  Square,
  Play,
  X,
  UserCheck,
  Pencil,
  SlidersHorizontal,
  ChevronDown,
  Download,
  EyeOff,
  GitBranch,
  Archive,
  QrCode,
  Command,
  MoreHorizontal,
  Info,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ValidationDossier, ValidationStep } from './validationData';
import { splitActSections } from './diffUtils';
import { ActComparison } from './ActComparison';
import { AnonymizationModal } from './AnonymizationModal';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { QrCodeModal } from './QrCodeModal';
import { ClickToCopyRef } from '@/components/ClickToCopyRef';
import { useWorkspace } from '../../workspace/context';
import { workflowPresentation } from '../workflow-presentation.mjs';
import './validation-reader.css';

interface MayorValidationInboxProps {
  dossiers: ValidationDossier[];
  initialDossierId?: string;
  onUpdateDossier: (updated: ValidationDossier) => void;
  onViewBpmn: (dossierId: string) => void;
}

function dossierFromHash(dossiers: ValidationDossier[], params: URLSearchParams) {
  const id = params.get('dossier');
  return dossiers.find(dossier => dossier.id === id);
}

function workflowHashParams() {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  const query = hash.indexOf('?');
  return new URLSearchParams(query < 0 ? '' : hash.slice(query + 1));
}

const dossierStatuses = {
  pending: 'En cours de validation',
  signed: 'Visa simulé',
  rejected: 'Refusé',
  returned: 'Renvoyé pour correction',
} satisfies Record<ValidationDossier['status'], string>;

const stepStatuses = {
  completed: 'Terminée',
  active: 'En cours',
  upcoming: 'À venir',
  rejected: 'Refusée',
  returned: 'Renvoyée',
} satisfies Record<ValidationStep['status'], string>;

type DossierFilter = 'all_pending' | 'service_pool' | 'pending_dgs' | 'history';
type ActViewMode = 'final' | 'diff';

function readActView(): ActViewMode {
  return workflowHashParams().get('lecture') === 'comparatif' ? 'diff' : 'final';
}

function auditTime(timestamp: string) {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})\s*·\s*(\d{2}):(\d{2})$/.exec(timestamp);
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}T${parts[4]}:${parts[5]}` : '';
}

export function MayorValidationInbox({
  dossiers,
  initialDossierId,
  onUpdateDossier,
  onViewBpmn,
}: MayorValidationInboxProps) {
  const {session, bootstrap, activeCommissionId} = useWorkspace();
  const {history} = useRouter();
  const canSimulateSignature = workflowPresentation(session, bootstrap?.access) === 'simulation';
  const [selectedDossierId, setSelectedDossierId] = useState(() =>
    dossierFromHash(dossiers, workflowHashParams())?.id ?? initialDossierId ?? dossiers[0]?.id ?? '');
  const [activeFilter, setActiveFilter] = useState<DossierFilter>(() => {
    const dossier = dossiers.find(item => item.id === selectedDossierId);
    return dossier && dossier.status !== 'pending' ? 'history' : 'all_pending';
  });
  const [searchQuery, setSearchQuery] = useState('');

  function replaceReaderSearch(params: URLSearchParams) {
    const {pathname, state} = history.location;
    history.replace(`${pathname}?${params}`, state);
  }

  function selectDossier(dossierId: string) {
    setSelectedDossierId(dossierId);
    const params = workflowHashParams();
    params.set('dossier', dossierId);
    if (dossierId !== selectedDossierId) params.delete('lecture');
    replaceReaderSearch(params);
  }

  // 3-state tangible signing feedback
  const [signFeedbackState, setSignFeedbackState] = useState<'idle' | 'sealing' | 'signed'>('idle');
  const [signedReceiptTime, setSignedReceiptTime] = useState('');
  const [isSignConfirmModalOpen, setIsSignConfirmModalOpen] = useState(false);

  // Decision state
  const [decisionComment, setDecisionComment] = useState('');
  const [isObservationOpen, setIsObservationOpen] = useState(false);
  const [isRollbackModalOpen, setIsRollbackModalOpen] = useState(false);
  const [rollbackTargetStep, setRollbackTargetStep] = useState<string>('step-ctm');
  const [isDirectRollbackException, setIsDirectRollbackException] = useState(true);
  const [rollbackReason, setRollbackReason] = useState('Précisions requises sur les servitudes de recul et l’altimétrie du faîtage.');

  // Rejection modal state (no browser prompt)
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectMotif, setRejectMotif] = useState('');

  // Parapheur en rafale & validation par lot
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [isParapheurModeOpen, setIsParapheurModeOpen] = useState(false);
  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);
  const [parapheurIndex, setParapheurIndex] = useState(0);
  // i-Parapheur & Export PDF/A state
  const [parapheurDossierId, setParapheurDossierId] = useState<string | null>(null);
  const [isPushingParapheur, setIsPushingParapheur] = useState(false);

  // Delegation
  const [delegationInfo] = useState<{ active: boolean; delegate: string } | null>(() => {
    try {
      const s = localStorage.getItem('mayortech_absence_delegation');
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  });

  // Current selected dossier
  const selectedDossier = dossiers.find((d) => d.id === selectedDossierId) || dossiers[0];
  const pendingDossiers = dossiers.filter((d) => d.status === 'pending');
  const auditTrail = selectedDossier?.auditTrail.map(entry => ({entry, time: auditTime(entry.timestamp)})) ?? [];
  if (auditTrail.every(item => item.time)) auditTrail.sort((a, b) => a.time.localeCompare(b.time));

  // Current step & CTA helpers
  const currentStep = selectedDossier?.steps[selectedDossier.currentStepIndex] || selectedDossier?.steps[0];
  const isStepCtm = Boolean(currentStep?.id === 'step-ctm' || currentStep?.label.toLowerCase().includes('ctm') || currentStep?.label.toLowerCase().includes('technique'));
  const isStepMaire = Boolean(currentStep?.label.toLowerCase().includes('maire') || currentStep?.role.toLowerCase().includes('maire'));
  const isStepSocial = Boolean(selectedDossier?.isConfidentialCCAS || currentStep?.label.toLowerCase().includes('social') || currentStep?.id.includes('ccas'));

  const dynamicPrimaryCta = isStepCtm
    ? 'Valider et transmettre à la DGS'
    : isStepMaire
    ? 'Simuler le visa final'
    : isStepSocial
    ? 'Valider et transmettre au Président du CCAS'
    : 'Simuler le visa pour le maire';

  const dynamicRollbackCta = isStepCtm
    ? 'Renvoyer à l’Agent'
    : isStepMaire
    ? 'Renvoyer à la DGS'
    : isStepSocial
    ? 'Renvoyer pour pièces'
    : 'Renvoyer au CTM';


  // Inline Typo Correction & Change Highlight
  const [isEditingArticle, setIsEditingArticle] = useState(false);
  const [editedArticleText, setEditedArticleText] = useState(selectedDossier?.previewArticle || '');
  const [actViewMode, setActViewMode] = useState<ActViewMode>(readActView);
  const [isAnonymizationModalOpen, setIsAnonymizationModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isQrCodeModalOpen, setIsQrCodeModalOpen] = useState(false);
  const [showAttachedDocuments, setShowAttachedDocuments] = useState(false);
  const attachmentsId = React.useId();
  const attachmentsRef = React.useRef<HTMLElement>(null);
  const attachmentsHeading = React.useRef<HTMLHeadingElement>(null);
  const attachmentsTrigger = React.useRef<HTMLButtonElement>(null);

  function changeActView(mode: ActViewMode) {
    setActViewMode(mode);
    if (!selectedDossier) return;
    const params = workflowHashParams();
    params.set('dossier', selectedDossier.id);
    if (mode === 'diff') params.set('lecture', 'comparatif');
    else params.delete('lecture');
    replaceReaderSearch(params);
  }

  React.useEffect(() => {
    const section = attachmentsRef.current;
    if (showAttachedDocuments && section?.parentElement && getComputedStyle(section.parentElement).position !== 'sticky') {
      section.scrollIntoView({block: 'start'});
      attachmentsHeading.current?.focus({preventScroll: true});
    }
  }, [showAttachedDocuments]);

  const handleDownloadProofBundle = async () => {
    if (!selectedDossier || !canSimulateSignature) return;
    try {
      const res = await fetch(`/api/v1/workflows/${encodeURIComponent(selectedDossier.id)}/proof-bundle`);
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `dossier-preuve-${selectedDossier.id}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        toast.success('Archive de recette téléchargée.');
      } else {
        throw new Error('Erreur de téléchargement.');
      }
    } catch {
      toast.error('Le dossier de preuve est indisponible.');
    }
  };

  React.useEffect(() => {
    if (selectedDossier) {
      setEditedArticleText(selectedDossier.previewArticle);
      setIsEditingArticle(false);
      setActViewMode(readActView());
      setShowAttachedDocuments(false);
      setSignFeedbackState('idle');
    }
  }, [selectedDossier?.id]);

  // Handle URL hash parameters (e.g. #/workflows?dossier=PC-2026-042 or ?parapheur=1)
  React.useEffect(() => {
    const updateFromHash = () => {
      const params = workflowHashParams();
      const target = dossierFromHash(dossiers, params);
      if (target) {
        setSelectedDossierId(target.id);
        setActViewMode(readActView());
        setActiveFilter(filter => target.status !== 'pending' ? 'history' : filter === 'history' ? 'all_pending' : filter);
      }
      if (canSimulateSignature && params.get('parapheur') === '1') {
        setIsParapheurModeOpen(true);
      }
    };

    updateFromHash();
    window.addEventListener('hashchange', updateFromHash);
    return () => window.removeEventListener('hashchange', updateFromHash);
  }, [dossiers, canSimulateSignature]);

  const handleSaveTypoFix = () => {
    if (!selectedDossier || !canSimulateSignature) return;
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} · ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const newAuditEntry = {
      timestamp: formattedDate,
      author: 'Nora Delvaux (DGS)',
      role: 'Direction Générale (DGS)',
      action: 'visa' as const,
      stepName: 'Modification de coquille en relecture',
      comment: 'Correction du texte dans la simulation · Version v1.1',
    };

    const updated: ValidationDossier = {
      ...selectedDossier,
      originalArticle: selectedDossier.originalArticle || selectedDossier.previewArticle,
      previewArticle: editedArticleText,
      isEditedInReview: true,
      editVersion: 'v1.1',
      auditTrail: [newAuditEntry, ...selectedDossier.auditTrail],
    };

    onUpdateDossier(updated);
    setIsEditingArticle(false);
    toast.success('Modification appliquée à l’exemple de recette.');
  };

  // Keyboard shortcuts for Mode Parapheur
  React.useEffect(() => {
    if (!isParapheurModeOpen || !canSimulateSignature) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsParapheurModeOpen(false);
      } else if (e.key === 'v' || e.key === 'V') {
        if (parapheurIndex < pendingDossiers.length) {
          const cur = pendingDossiers[parapheurIndex];
          onUpdateDossier({
            ...cur,
            status: 'signed',
            currentStepIndex: cur.steps.length - 1
          });
          toast.success('Visa simulé dans l’exemple de recette.');
          setParapheurIndex(prev => prev + 1);
        }
      } else if (e.key === 'ArrowRight') {
        setParapheurIndex(prev => Math.min(pendingDossiers.length - 1, prev + 1));
      } else if (e.key === 'r' || e.key === 'R') {
        if (parapheurIndex < pendingDossiers.length) {
          selectDossier(pendingDossiers[parapheurIndex].id);
          setIsParapheurModeOpen(false);
          setIsRollbackModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isParapheurModeOpen, parapheurIndex, pendingDossiers, onUpdateDossier, canSimulateSignature]);

  // Filtering dossiers
  const filteredDossiers = dossiers.filter((d) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = d.id.toLowerCase().includes(q);
      const matchTitle = d.title.toLowerCase().includes(q);
      const matchApplicant = d.applicant.toLowerCase().includes(q);
      if (!matchId && !matchTitle && !matchApplicant) return false;
    }

    if (activeFilter === 'all_pending') {
      return d.status === 'pending';
    }
    if (activeFilter === 'service_pool') {
      return d.status === 'pending' && d.currentStepIndex < 2; // Earlier service steps
    }
    if (activeFilter === 'pending_dgs') {
      return d.status === 'pending' && d.currentStepIndex >= 2;
    }
    if (activeFilter === 'history') {
      return d.status === 'signed' || d.status === 'rejected' || d.status === 'returned';
    }
    return true;
  });

  // Next pending dossier in the active list
  const nextDossier = filteredDossiers.find((d) => d.id !== selectedDossierId && d.status === 'pending');

  // Action: Valider & Signer (3-state tangible signing)
  const handleValidateAndSign = () => {
    if (!canSimulateSignature) {
      toast.info('La signature est réservée à un espace configuré.');
      return;
    }
    if (!selectedDossier || signFeedbackState === 'sealing') return;
    setSignFeedbackState('sealing');

    setTimeout(() => {
      const currentIdx = selectedDossier.currentStepIndex;
      const currentStep = selectedDossier.steps[currentIdx];
      const nextIdx = Math.min(currentIdx + 1, selectedDossier.steps.length - 1);
      const isFinal = currentIdx >= selectedDossier.steps.length - 1;

      const nowStr = new Date().toLocaleDateString('fr-FR') + ' à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

      const updatedSteps = selectedDossier.steps.map((st, idx) => {
        if (idx === currentIdx) {
          return {
            ...st,
            status: 'completed' as const,
            signedAt: nowStr,
            comment: decisionComment.trim() || 'Visa légal favorable accordé sans réserve.',
          };
        }
        if (idx === nextIdx && !isFinal) {
          return {
            ...st,
            status: 'active' as const,
          };
        }
        return st;
      });

      const isDelegated = Boolean(delegationInfo?.active);
      const authorName = isDelegated 
        ? `${delegationInfo?.delegate.split('·')[0].trim()} (Suppléant)`
        : (currentStep?.actor || 'Nora Delvaux (DGS)');
      const authorRole = isDelegated 
        ? 'Adjoint au Maire (Par délégation pour le Maire empêché)'
        : (currentStep?.role || 'Direction Générale des Services');
      const commentText = isDelegated
        ? (decisionComment.trim() || 'Signé pour le Maire empêché par délégation selon arrêté ARR-2026-DEL-001.')
        : (decisionComment.trim() || 'Visa légal et financier favorable accordé.');

      const updatedAudit = [
        ...selectedDossier.auditTrail,
        {
          timestamp: nowStr,
          author: authorName,
          role: authorRole,
          action: 'visa' as const,
          stepName: currentStep?.label || 'Visa DGS',
          comment: commentText,
        },
      ];

      const updatedDossier: ValidationDossier = {
        ...selectedDossier,
        currentStepIndex: isFinal ? currentIdx : nextIdx,
        status: isFinal ? 'signed' : 'pending',
        steps: updatedSteps,
        auditTrail: updatedAudit,
      };

      onUpdateDossier(updatedDossier);
      setDecisionComment('');
      setSignedReceiptTime(nowStr);
      setSignFeedbackState('signed');
      toast.success('Étape validée dans la simulation.');
    }, 250);
  };

  // Global Keyboard Shortcuts (J, K, V, R, P, ?)
  React.useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if (isParapheurModeOpen) return;
      const activeEl = document.activeElement;
      const tag = (activeEl?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (activeEl as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setIsShortcutsModalOpen(true);
        return;
      }
      if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        const currIdx = filteredDossiers.findIndex((d) => d.id === selectedDossier?.id);
        if (currIdx >= 0 && currIdx < filteredDossiers.length - 1) {
          selectDossier(filteredDossiers[currIdx + 1].id);
        }
        return;
      }
      if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        const currIdx = filteredDossiers.findIndex((d) => d.id === selectedDossier?.id);
        if (currIdx > 0) {
          selectDossier(filteredDossiers[currIdx - 1].id);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (canSimulateSignature && !(isStepMaire && activeCommissionId !== 'elu-maire')) {
          setIsSignConfirmModalOpen(true);
        }
        return;
      }
      if (canSimulateSignature && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        setIsObservationOpen(true);
        setIsRollbackModalOpen(true);
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setShowAttachedDocuments((prev) => !prev);
        return;
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [isParapheurModeOpen, filteredDossiers, selectedDossier, delegationInfo, canSimulateSignature, isStepMaire, activeCommissionId]);

  // Action: Pousser vers i-Parapheur (Bac à sable)
  const handlePushToParapheur = async () => {
    if (!canSimulateSignature) {
      toast.info('La signature est réservée à un espace configuré.');
      return;
    }
    if (!selectedDossier) return;
    setIsPushingParapheur(true);
    try {
      const res = await fetch('/api/v1/connectors/parapheur/simulate-sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Travaux' },
        body: JSON.stringify({
          dossier_id: selectedDossier.id,
          signer_name: 'Camille Rivel (Maire)',
          role: 'Maire de Keravel-sur-Rive',
        }),
      });
      if (!res.ok) throw new Error('Simulation indisponible');
      const data = await res.json();
      if (data.status !== 'success' || data.action !== 'recorded_simulation' ||
          data.simulation !== true || data.dossier_id !== selectedDossier.id) throw Error();
      setParapheurDossierId(selectedDossier.id);
      toast.success('Le serveur a confirmé la simulation du parapheur.');
    } catch {
      toast.error('La simulation a échoué.');
    } finally {
      setIsPushingParapheur(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!selectedDossier || !canSimulateSignature) return;
    try {
      const response = await fetch(`/api/v1/workflows/instances/${encodeURIComponent(selectedDossier.id)}/export-pdf`);
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/pdf')) throw Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedDossier.id}_recette.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Le PDF de recette est indisponible.');
    }
  };

  const copyReviewLink = async () => {
    if (!selectedDossier || !canSimulateSignature) return;
    try {
      const response = await fetch(`/api/v1/validation/${encodeURIComponent(selectedDossier.id)}/magic-link`, {
        method: 'POST', headers: {'X-Requested-With': 'Travaux'},
      });
      const data = await response.json();
      if (!response.ok || data.status !== 'created' || typeof data.token !== 'string' || !data.token) throw Error();
      const url = new URL('/demo.html', window.location.origin);
      url.hash = '/quick-sign/' + encodeURIComponent(data.token);
      await navigator.clipboard.writeText(url.href);
      setIsMoreActionsOpen(false);
      toast.success('Lien de recette copié.');
    } catch {
      toast.error('Le lien de recette n’a pas pu être copié.');
    }
  };

  // Action: Renvoyer à une étape
  const handleConfirmRollback = () => {
    if (!selectedDossier || !canSimulateSignature) return;
    if (!rollbackReason.trim()) {
      toast.error('Le motif du renvoi est strictement obligatoire.');
      return;
    }

    const targetIdx = selectedDossier.steps.findIndex((s) => s.id === rollbackTargetStep);
    if (targetIdx < 0) return;

    const targetStep = selectedDossier.steps[targetIdx];
    const nowStr = new Date().toLocaleDateString('fr-FR') + ' à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    const updatedSteps = selectedDossier.steps.map((st, idx) => {
      if (idx === targetIdx) {
        return {
          ...st,
          status: 'returned' as const,
        };
      }
      if (idx > targetIdx) {
        return {
          ...st,
          status: 'upcoming' as const,
          signedAt: undefined,
          sha256: undefined,
        };
      }
      return st;
    });

    const updatedAudit = [
      ...selectedDossier.auditTrail,
      {
        timestamp: nowStr,
        author: 'Nora Delvaux (DGS)',
        role: 'Direction Générale',
        action: 'renvoi' as const,
        stepName: `Renvoi vers ${targetStep.label}`,
        comment: `Dossier renvoyé pour réexamen : ${rollbackReason.trim()}${isDirectRollbackException ? ' [Renvoi direct exceptionnel]' : ''}`,
      },
    ];

    const updatedDossier: ValidationDossier = {
      ...selectedDossier,
      currentStepIndex: targetIdx,
      status: 'pending',
      steps: updatedSteps,
      auditTrail: updatedAudit,
    };

    onUpdateDossier(updatedDossier);
    setIsRollbackModalOpen(false);
    toast.info(`Renvoi simulé vers « ${targetStep.label} ».`);
  };

  // Action: Refuser (modale accessible sobre sans prompt)
  const handleOpenRejectModal = () => {
    setRejectMotif('Pièces non conformes aux dispositions légales en vigueur.');
    setIsRejectModalOpen(true);
  };

  const handleConfirmReject = () => {
    if (!selectedDossier || !canSimulateSignature) return;
    const motif = rejectMotif.trim() || 'Clôture motivée du dossier sans suite favorable.';

    const nowStr = new Date().toLocaleDateString('fr-FR') + ' à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const currentIdx = selectedDossier.currentStepIndex;

    const updatedSteps = selectedDossier.steps.map((st, idx) => {
      if (idx === currentIdx) {
        return {
          ...st,
          status: 'rejected' as const,
          signedAt: nowStr,
          comment: motif,
        };
      }
      return st;
    });

    const updatedAudit = [
      ...selectedDossier.auditTrail,
      {
        timestamp: nowStr,
        author: 'Nora Delvaux (DGS)',
        role: 'Direction Générale',
        action: 'refus' as const,
        stepName: 'Refus simulé',
        comment: motif,
      },
    ];

    const updatedDossier: ValidationDossier = {
      ...selectedDossier,
      status: 'rejected',
      steps: updatedSteps,
      auditTrail: updatedAudit,
    };

    onUpdateDossier(updatedDossier);
    setIsRejectModalOpen(false);
    toast.info(`Refus simulé pour ${selectedDossier.id}.`);
  };

  return (
    <div className="validation-workspace w-full h-full relative flex flex-col font-sans text-[#171614] overflow-hidden">
      {canSimulateSignature&&<p className="shrink-0 px-4 py-2 text-xs text-[#4D4942]">Simulation de circuits</p>}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden bg-[#FCFBF8]">
        <aside className="validation-inbox w-full max-h-[32vh] md:max-h-none shrink-0 border-b md:border-b-0 md:border-r border-[#DDD7CB] bg-[#FCFBF8] flex flex-col" aria-label="File des dossiers">
          <div className="validation-inbox-tools">
            <label className="validation-inbox-search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Rechercher un dossier de validation</span>
              <input type="search" placeholder="Rechercher un dossier" value={searchQuery} onChange={event => setSearchQuery(event.target.value)}/>
            </label>
            <div role="group" aria-label="Filtrer les dossiers" className="validation-inbox-filters">
              {([
                { id: 'all_pending', label: `En cours (${pendingDossiers.length})` },
                { id: 'service_pool', label: `Instruction (${pendingDossiers.filter(d => d.currentStepIndex < 2).length})` },
                { id: 'pending_dgs', label: `Visa et signature (${pendingDossiers.filter(d => d.currentStepIndex >= 2).length})` },
                { id: 'history', label: 'Historique' },
              ] satisfies {id: DossierFilter; label: string}[]).map(tab => <button
                key={tab.id}
                type="button"
                aria-pressed={activeFilter === tab.id}
                onClick={() => setActiveFilter(tab.id)}
              >{tab.label}</button>)}
            </div>
          </div>

          {/* Liste simple séparée par des filets 1px */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#DDD7CB]">
            {filteredDossiers.length === 0 ? (
              <div className="p-6 text-center text-[#706B62] text-xs">
                {searchQuery.trim() ? 'Aucun dossier ne correspond à la recherche.' : 'Aucun dossier dans cette file.'}
              </div>
            ) : (
              filteredDossiers.map((d) => {
                const isSelected = selectedDossier?.id === d.id;
                const deadline = d.isTacitApproaching && Number.isFinite(d.daysRemaining)
                  ? `J−${d.daysRemaining}`
                  : d.slaDeadline?.split(' ')[0];

                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => selectDossier(d.id)}
                    className="validation-inbox-item"
                  >
                    <span className="validation-inbox-reference">{d.id}</span>
                    <strong className="validation-inbox-title">{d.title || d.circuitLabel}</strong>
                    <span className="validation-inbox-applicant">{d.applicant}</span>
                    <span className="validation-inbox-meta">
                      <span>{d.status === 'pending' ? d.steps[d.currentStepIndex]?.label ?? dossierStatuses[d.status] : dossierStatuses[d.status]}</span>
                      {deadline && d.status === 'pending' && <span>Échéance {deadline}</span>}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Colonne droite fluide (Detail Pane) */}
        {selectedDossier ? (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#FCFBF8] overflow-hidden">
            <section className="validation-pane-header" aria-label="Dossier ouvert">
              <div className="validation-pane-header-inner">
                <div className="validation-dossier-heading">
                  <div>
                    <h1>{selectedDossier.title || selectedDossier.circuitLabel}</h1>
                    <div className="validation-dossier-metadata">
                      <ClickToCopyRef key={selectedDossier.id} value={selectedDossier.id} />
                      {selectedDossier.applicant && <span>{selectedDossier.applicant}</span>}
                      {selectedDossier.editVersion && <span>Version {selectedDossier.editVersion}</span>}
                      {selectedDossier.isConfidentialCCAS && <span className="validation-dossier-status" data-status="rejected">Secret CCAS</span>}
                    </div>
                  </div>

                  <details key={selectedDossier.id} className="validation-legal-details">
                    <summary className="validation-secondary-button"><Info size={15} aria-hidden="true" /> Détails du circuit</summary>
                    <div>
                      <dl>
                        <dt>Délégation</dt>
                        <dd>{selectedDossier.delegationRuleApplied || 'Délégation non renseignée'}</dd>
                        <dt>Délai</dt>
                        <dd>{selectedDossier.legalStatusNotice || selectedDossier.slaDeadline || 'Échéance non renseignée'}</dd>
                      </dl>
                      <button type="button" className="validation-secondary-button" onClick={() => onViewBpmn(selectedDossier.id)}>
                        <GitFork size={14} aria-hidden="true" /> Ouvrir le suivi du circuit
                      </button>
                    </div>
                  </details>
                </div>
                <div className="validation-dossier-current">
                  <span className="validation-dossier-status" data-status={selectedDossier.status}>
                    {selectedDossier.status === 'pending' && isStepMaire ? 'En attente de signature' : dossierStatuses[selectedDossier.status]}
                  </span>
                  {currentStep && selectedDossier.status === 'pending' && <p>
                    <span>Étape actuelle</span> <strong>{currentStep.label}</strong>
                  </p>}
                </div>
              </div>
            </section>

            <div className="validation-reading-viewport flex-1 min-h-0 overflow-y-auto bg-[#F4F1EA] p-3 sm:p-6">
              <div className="validation-reader-layout">
              <div className="validation-reader-document">
              <div className="validation-reader-toolbar">
                <div role="group" aria-label="Présentation de l’acte" className="validation-segmented">
                  <button type="button" aria-pressed={actViewMode === 'final'} onClick={() => changeActView('final')}>Texte final</button>
                  <button type="button" aria-pressed={actViewMode === 'diff'} onClick={() => changeActView('diff')}>Comparatif</button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {selectedDossier.isConfidentialCCAS || selectedDossier.commissionId === 'commission-2' ? (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#A62A22] bg-[#FAF0EE] border border-[#DDD7CB] rounded-[2px]"
                      title="Dossier d'action sociale / CCAS couvert par le secret professionnel (Art. L. 226-13 du Code Pénal)"
                    >
                      <Lock size={11} />
                      <span>Non publiable · Secret L.226-13</span>
                    </span>
                  ) : canSimulateSignature ? (
                    <button
                      type="button"
                      onClick={() => setIsAnonymizationModalOpen(true)}
                      className="text-[#4D4942] hover:text-[#16379E] text-xs font-medium flex items-center gap-1 cursor-pointer"
                      title="Prévisualiser le masquage des données"
                    >
                      <EyeOff size={13} />
                      <span>Aperçu anonymisé</span>
                    </button>
                  ) : null}
                  <button
                    ref={attachmentsTrigger}
                    type="button"
                    aria-expanded={showAttachedDocuments}
                    aria-controls={attachmentsId}
                    onClick={() => setShowAttachedDocuments(show => !show)}
                    className="validation-secondary-button"
                  >
                    <Paperclip size={15} aria-hidden="true" />
                    <span>Pièces ({selectedDossier.documents.length})</span>
                  </button>
                  {canSimulateSignature && <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="text-[#4D4942] hover:text-[#16379E] text-xs font-medium flex items-center gap-1 cursor-pointer"
                    title="Télécharger le PDF de recette"
                  >
                    <Download size={13} />
                    <span>PDF de recette</span>
                  </button>}
                </div>
              </div>

              {/* Récépissé i-Parapheur si actif */}
              {parapheurDossierId === selectedDossier.id && (
                <div className="mb-3 p-3 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1E5A3B] flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="text-[#1E5A3B]" />
                      <span>Simulation du parapheur confirmée</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4D4942]">
                    Réponse simulée du parapheur de recette.
                  </p>
                </div>
              )}

              <article className="validation-reader-paper bg-[#FFFFFF] border border-[#DDD7CB] rounded-[2px] p-4 sm:p-8 text-[#171614]" aria-label="Texte de l’acte">
                {/* En-tête officiel de l'acte */}
                {(() => {
                  const isCcas = Boolean(selectedDossier.isConfidentialCCAS) || selectedDossier.id.startsWith('CCAS');
                  const isMarche = selectedDossier.circuitType === 'marche';
                  const isArrete = selectedDossier.circuitType === 'arrete';

                  const headerPole = isCcas
                    ? "Centre Communal d'Action Sociale (CCAS)"
                    : isMarche
                    ? "Direction Générale des Services · Commande Publique"
                    : isArrete
                    ? "Direction Générale des Services · Pôle Urbanisme, Travaux & Ports"
                    : "Direction Générale des Services · Pôle Aménagement & Urbanisme";

                  const legalVisas = isCcas
                    ? "Vu le Code Général des Collectivités Territoriales et le Code de l'Action Sociale et des Familles ;"
                    : isMarche
                    ? "Vu le Code Général des Collectivités Territoriales et le Code de la Commande Publique ;"
                    : isArrete
                    ? "Vu le Code Général des Collectivités Territoriales et le Code de la Route ;"
                    : "Vu le Code Général des Collectivités Territoriales et le Code de l’Urbanisme ;";

                  return (
                    <div className="text-center pb-4 mb-5 border-b border-[#DDD7CB] font-sans text-xs space-y-1">
                      <p className="font-semibold uppercase tracking-widest text-[#171614] text-[11px]">
                        RÉPUBLIQUE FRANÇAISE · DÉPARTEMENT DU VALLÉE DES RIVES · VILLE DE KERAVEL-SUR-RIVE
                      </p>
                      <p className="text-[11px] text-[#706B62] font-mono">
                        {headerPole}
                      </p>
                      <p className="text-[11px] text-[#706B62] italic mt-1 font-serif">
                        {legalVisas}
                      </p>
                    </div>
                  );
                })()}

                {actViewMode === 'diff' ? (
                  <ActComparison key={selectedDossier.id} before={selectedDossier.originalArticle} after={selectedDossier.previewArticle} version={selectedDossier.editVersion} />
                ) : isEditingArticle ? (
                  <div className="space-y-3 font-sans">
                    <label className="sr-only" htmlFor={attachmentsId + '-edit'}>Texte de l’acte</label>
                    <textarea
                      id={attachmentsId + '-edit'}
                      rows={8}
                      value={editedArticleText}
                      onChange={(e) => setEditedArticleText(e.target.value)}
                      className="w-full p-3 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] text-sm font-serif leading-relaxed text-[#171614]"
                    />
                    <div className="flex items-center justify-end gap-2 text-xs">
                      <Button variant="outline" size="sm" onClick={() => setIsEditingArticle(false)}>Annuler</Button>
                      <Button size="sm" onClick={handleSaveTypoFix}>Enregistrer la correction</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {canSimulateSignature && <button type="button" className="validation-secondary-button mb-3" onClick={() => {
                      setEditedArticleText(selectedDossier.previewArticle);
                      setIsEditingArticle(true);
                    }}><Pencil size={14} aria-hidden="true" /> Corriger le texte</button>}
                    <div className="validation-act-text">
                      {splitActSections(selectedDossier.previewArticle).map(section => <section className="validation-act-section" key={section.id}>
                        {section.label && <h2>{section.label}</h2>}
                        <p className="act-paragraph">{section.content}</p>
                      </section>)}
                    </div>
                  </>
                )}

                {/* Bloc de signature officiel */}
                <div className="pt-4 mt-4 border-t border-[#DDD7CB] text-right font-sans text-xs">
                  <p className="text-[#706B62] text-[11px]">Fait à Keravel-sur-Rive, le 22/11/2026</p>
                  {delegationInfo?.active ? (
                    <div className="space-y-0.5 mt-1">
                      <p className="font-medium text-[#4D4942]">
                        {selectedDossier.isConfidentialCCAS
                          ? 'Pour le Président du CCAS de Keravel-sur-Rive empêché et par délégation,'
                          : 'Pour le Maire empêché et par délégation,'}
                      </p>
                      <p className="font-semibold text-[#16379E] text-xs">{delegationInfo.delegate.split('·')[0].trim()}</p>
                      <p className="text-[10px] text-[#706B62] italic">
                        {selectedDossier.status === 'signed'
                          ? 'Exemple de suppléance · Visa simulé'
                          : 'Arrêté municipal de suppléance n° ARR-2026-DEL-001'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-0.5 mt-1">
                      <p className="font-medium text-[#4D4942]">
                        {selectedDossier.isConfidentialCCAS
                          ? 'Pour le Président du CCAS de Keravel-sur-Rive,'
                          : 'Le Maire de Keravel-sur-Rive,'}
                      </p>
                      <p className="font-semibold text-[#16379E] text-xs">Camille Rivel</p>
                      <p className="text-[10px] text-[#706B62] italic">
                        {selectedDossier.status === 'signed'
                          ? (selectedDossier.isConfidentialCCAS
                              ? 'Président du CCAS de Keravel-sur-Rive'
                              : 'Maire de Keravel-sur-Rive')
                          : (selectedDossier.isConfidentialCCAS
                              ? 'Président du CCAS de Keravel-sur-Rive'
                              : 'Maire de Keravel-sur-Rive')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Tampon Juridique eIDAS / SHA-256 ou Projet non encore exécutoire */}
                <div className="pt-3 mt-4 border-t border-[#DDD7CB] flex items-center justify-between text-[10px] font-mono text-[#706B62]">
                  {selectedDossier.status === 'signed' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck size={13} className="text-[#1E5A3B]" />
                        <span className="text-[#1E5A3B] font-medium">Visa simulé · Acte fictif</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck size={13} className="text-[#706B62]" />
                        <span>Projet d’acte fictif</span>
                      </div>
                      <span className="text-[#945A14] font-sans italic text-[11px]">Acte non signé</span>
                    </>
                  )}
                </div>
              </article>
              </div>

              <aside className="validation-reader-context" aria-label="Suivi du dossier">
                <section id={attachmentsId} ref={attachmentsRef} hidden={!showAttachedDocuments} className="validation-context-panel" aria-labelledby={attachmentsId + '-heading'}>
                  <div className="validation-context-heading">
                    <h2 id={attachmentsId + '-heading'} ref={attachmentsHeading} tabIndex={-1}>
                      <Paperclip size={16} aria-hidden="true" /> Pièces justificatives ({selectedDossier.documents.length})
                    </h2>
                    <button type="button" className="validation-secondary-button validation-return-text" onClick={() => {
                      setShowAttachedDocuments(false);
                      attachmentsTrigger.current?.focus();
                    }}><ArrowLeft size={14} aria-hidden="true" /> Revenir au texte</button>
                  </div>
                  {selectedDossier.documents.length ? <>
                    <ul className="validation-attachment-list">
                      {selectedDossier.documents.map((doc, index) => (
                        <li key={doc.name + index}>
                          <FileText size={16} aria-hidden="true" />
                          <div>
                            <strong>{doc.name.replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ')}</strong>
                            <p>{[doc.name.split('.').at(-1)?.toUpperCase(), doc.size, doc.type].filter(Boolean).join(' · ')}</p>
                            {doc.badge && <p>{doc.badge}</p>}
                            <p className="validation-attachment-name">{doc.name}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="validation-context-note">Les fichiers d’origine sont indisponibles dans cet exemple.</p>
                  </> : <p className="validation-context-note">Aucune pièce n’est rattachée à ce dossier.</p>}
                </section>

                {selectedDossier.steps.length > 0 && <section className="validation-context-panel">
                  <h2 className="validation-context-heading"><GitFork size={16} aria-hidden="true" /> Étapes du circuit</h2>
                  <ol className="validation-step-list">
                    {selectedDossier.steps.map(step => <li key={step.id} aria-current={step.id === currentStep?.id && selectedDossier.status === 'pending' ? 'step' : undefined}>
                      <div><strong>{step.label}</strong> <span>{stepStatuses[step.status]}</span></div>
                      <p>{step.actor}{step.signedAt ? ' · ' + step.signedAt : ''}</p>
                    </li>)}
                  </ol>
                </section>}

                <section className="validation-context-panel">
                  <h2 className="validation-context-heading"><ShieldCheck size={16} aria-hidden="true" /> Historique du circuit</h2>
                  {auditTrail.length ? <ol className="validation-audit-list">
                    {auditTrail.map(({entry, time}, index) => (
                      <li key={entry.timestamp + index}>
                        <strong>{entry.stepName}</strong>
                        <p>{entry.author} · {entry.role}</p>
                        {time ? <time dateTime={time}>{entry.timestamp}</time> : <span>{entry.timestamp}</span>}
                        <p>{entry.comment}</p>
                        {entry.sha256 && <div className="validation-audit-fingerprint">
                          <span>Empreinte d’exemple</span>
                          <ClickToCopyRef
                            kind="fingerprint"
                            value={entry.sha256}
                            label={entry.sha256.length > 24 ? entry.sha256.slice(0, 16) + '…' + entry.sha256.slice(-8) : entry.sha256}
                          />
                        </div>}
                      </li>
                    ))}
                  </ol> : <p className="validation-context-note">Aucune étape n’a été journalisée.</p>}
                </section>
              </aside>
              </div>
            </div>

            {canSimulateSignature && <div className="shrink-0 min-h-14 border-t border-[#DDD7CB] bg-[#FCFBF8] p-2 sm:px-6 flex flex-wrap gap-2 items-center justify-between">
              {/* Gauche : menu ⋯ Autres actions */}
              <div className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                  className="text-xs px-2.5 py-1.5 bg-[#FCFBF8] border-[#DDD7CB] hover:bg-[#ECE7DC] text-[#171614] cursor-pointer rounded-[4px] flex items-center gap-1.5"
                  title="Autres actions"
                >
                  <MoreHorizontal size={15} />
                  <span>Actions</span>
                </Button>
                {isMoreActionsOpen && canSimulateSignature && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] p-1.5 z-50 text-xs space-y-1 animate-in zoom-in-95 duration-100 font-sans">
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); void handlePushToParapheur(); }}
                      disabled={isPushingParapheur}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Cpu size={14} className="text-[#16379E]" />
                      <span>{isPushingParapheur ? "Envoi en cours..." : "i-Parapheur (Bac à sable)"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); handleDownloadPdf(); }}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Download size={14} className="text-[#16379E]" />
                      <span>Télécharger le PDF de recette</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); void handleDownloadProofBundle(); }}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Archive size={14} className="text-[#16379E]" />
                      <span>Dossier de preuve (.zip)</span>
                    </button>
                    {!(selectedDossier.isConfidentialCCAS || selectedDossier.commissionId === 'commission-2') && (
                      <button
                        type="button"
                        onClick={() => { setIsMoreActionsOpen(false); setIsAnonymizationModalOpen(true); }}
                        className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                      >
                        <EyeOff size={14} className="text-[#16379E]" />
                        <span>Version anonymisée RGPD</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); setIsQrCodeModalOpen(true); }}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <QrCode size={14} className="text-[#16379E]" />
                      <span>Afficher le code QR de recette</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyReviewLink()}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Smartphone size={14} className="text-[#16379E]" />
                      <span>Copier le lien de recette</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); setIsShortcutsModalOpen(true); }}
                      className="w-full p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Command size={14} className="text-[#16379E]" />
                      <span>Raccourcis clavier (?)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsMoreActionsOpen(false); handleOpenRejectModal(); }}
                      className="w-full p-2 rounded-[2px] hover:bg-[#FAF0EE] text-[#4D4942] hover:text-[#A62A22] font-semibold flex items-center gap-2 text-left cursor-pointer border-t border-[#DDD7CB]"
                    >
                      <XCircle size={14} className="text-[#A62A22]" />
                      <span>Refuser le dossier</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Droite : bouton outline Renvoyer + unique bouton plein primaire Signer et sceller */}
              <div className="flex items-center gap-3">
                {isStepMaire && activeCommissionId !== 'elu-maire' ? (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#ECE7DC] border border-[#DDD7CB] text-xs text-[#4D4942]">
                      <Lock size={13} className="text-[#945A14]" />
                      <span className="font-medium">En attente de signature du Maire</span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIsObservationOpen(true);
                        setIsRollbackModalOpen(true);
                      }}
                      className="text-xs font-medium bg-[#FCFBF8] border-[#DDD7CB] hover:bg-[#FAF0EE] text-[#A62A22] rounded-[4px]"
                    >
                      <span>Retirer du parapheur</span>
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { setIsObservationOpen(true); setIsRollbackModalOpen(true); }}
                      className="text-xs font-medium bg-[#FCFBF8] border-[#DDD7CB] hover:bg-[#ECE7DC] text-[#4D4942] hover:text-[#A62A22] cursor-pointer rounded-[4px]"
                    >
                      <RotateCcw size={14} className="mr-1.5 text-[#706B62]" />
                      <span>{dynamicRollbackCta}</span>
                    </Button>

                    {signFeedbackState === 'signed' ? (
                      <div className="flex items-center gap-2 bg-[#FCFBF8] border border-[#DDD7CB] px-3 py-1.5 rounded-[2px] animate-in fade-in duration-150">
                        <CheckCircle2 size={15} className="text-[#1E5A3B] shrink-0" />
                        <div className="text-left">
                          <span className="text-xs font-semibold text-[#1E5A3B] block">Visa simulé</span>
                          <span className="text-[10px] text-[#706B62]">{signedReceiptTime}</span>
                        </div>
                        {nextDossier && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              selectDossier(nextDossier.id);
                              setSignFeedbackState('idle');
                            }}
                            className="text-xs font-medium bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] px-3 py-1.5 rounded-[4px] cursor-pointer ml-2"
                          >
                            <span>Dossier suivant →</span>
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={signFeedbackState === 'sealing'}
                        onClick={handleValidateAndSign}
                        className="text-xs font-medium bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] cursor-pointer px-4 py-2 rounded-[4px] flex items-center gap-1.5"
                      >
                        {signFeedbackState === 'sealing' ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-[#FCFBF8]/30 border-t-[#FCFBF8] rounded-full animate-spin" />
                            <span>Simulation…</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={14} className="text-[#FCFBF8]" />
                            <span>{dynamicPrimaryCta}</span>
                          </>
                        )}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[#706B62] text-xs">
            <h1 className="sr-only">Dossiers à valider</h1>
            Sélectionnez un dossier dans la liste pour afficher l'acte
          </div>
        )}
      </div>

      {/* Rollback Directive Modal (Renvoyer à une étape) */}
      {canSimulateSignature && isRollbackModalOpen && selectedDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-[2px] bg-[#ECE7DC] text-[#945A14] flex items-center justify-center border border-[#DDD7CB]">
                  <RotateCcw className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#171614] leading-snug">
                    Renvoyer le dossier à une étape
                  </h3>
                  <p className="text-xs text-[#706B62]">
                    Dossier {selectedDossier.id} · {selectedDossier.circuitLabel}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRollbackModalOpen(false)}
                className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              {/* Upstream Steps Radios */}
              <div className="space-y-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                  Sélectionnez l’étape de renvoi (destinataire réel)
                </label>
                <div className="space-y-2">
                  {[
                    { id: 'step-dgs', label: 'Direction Générale des Services (DGS)', actor: 'Nora Delvaux · Directrice Générale des Services (DGS)', desc: 'Contrôle régalien de régularité juridique et complétude' },
                    { id: 'step-ctm', label: 'Chef des Services Techniques (CTM)', actor: 'Émile Varenne · Services Techniques', desc: 'Réexamen technique réseaux & voirie' },
                    { id: 'step-agent', label: 'Agent instructeur / Guichet (ADS)', actor: 'Maël Rivaz · Instructrice ADS', desc: 'Demande de pièces complémentaires Cerfa au pétitionnaire' },
                  ].map((step) => {
                    const isSelected = rollbackTargetStep === step.id;
                    return (
                      <div
                        key={step.id}
                        onClick={() => setRollbackTargetStep(step.id)}
                        className={`p-3 rounded-[2px] border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[#945A14] bg-[#FCFBF8] ring-1 ring-[#945A14]'
                            : 'border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#171614]">{step.label}</span>
                          <input
                            type="radio"
                            name="rollbackStep"
                            checked={isSelected}
                            onChange={() => setRollbackTargetStep(step.id)}
                            className="text-[#945A14] focus:ring-[#945A14]"
                          />
                        </div>
                        <p className="text-[11px] text-[#4D4942] mt-0.5">{step.actor}</p>
                        <p className="text-[10px] text-[#706B62] mt-0.5">{step.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Preset Reasons */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                  Motifs rapides
                </span>
                <div className="flex flex-col gap-1.5">
                  {[
                    "Complément d'information technique requis (altimétrie et réseaux)",
                    "Pièce complémentaire Cerfa requise au pétitionnaire (PCMI5)",
                    "Précision sur l'imputation budgétaire M57 et délibération cadre",
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRollbackReason(preset)}
                      className="text-left text-[11px] px-2.5 py-1.5 rounded-[2px] bg-[#F4F1EA] hover:bg-[#ECE7DC] border border-[#DDD7CB] text-[#4D4942] transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Direct Rollback Exception Checkbox */}
              <div className="p-3 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] space-y-1">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDirectRollbackException}
                    onChange={(e) => setIsDirectRollbackException(e.target.checked)}
                    className="mt-0.5 text-[#16379E] rounded-[2px] focus:ring-[#16379E]"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-[#171614]">
                      Renvoi direct (exception hors boucle BPMN)
                    </span>
                    <p className="text-[11px] text-[#706B62]">
                      Autorise le recul immédiat du dossier sans exiger de transition cyclique prédéfinie dans le circuit standard.
                    </p>
                  </div>
                </label>
              </div>

              {/* Mandatory Reason */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62] flex items-center gap-1">
                  <span>Motif obligatoire du renvoi</span>
                  <span className="text-[#A62A22] font-semibold">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={rollbackReason}
                  onChange={(e) => setRollbackReason(e.target.value)}
                  placeholder="Expliquez précisément les pièces ou corrections attendues..."
                  className="w-full px-3 py-2 rounded-[2px] border border-[#DDD7CB] text-[#171614] bg-[#FCFBF8] focus:outline-none focus:border-[#16379E] text-xs font-serif resize-none"
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#DDD7CB]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsRollbackModalOpen(false)}
                  className="text-xs rounded-[4px] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614]"
                >
                  Annuler
                </Button>
                <Button
                  type="button"
                  disabled={!rollbackReason.trim()}
                  onClick={handleConfirmRollback}
                  className="bg-[#A62A22] hover:bg-[#8A231C] disabled:opacity-40 disabled:cursor-not-allowed text-[#FCFBF8] text-xs font-medium px-4 rounded-[4px] flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Confirmer le renvoi</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation de signature (Ctrl+Enter / Raccourci) */}
      {canSimulateSignature && isSignConfirmModalOpen && selectedDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#16379E]" />
                <h3 className="text-sm font-semibold text-[#171614]">Confirmer le visa simulé</h3>
              </div>
              <button onClick={() => setIsSignConfirmModalOpen(false)} className="p-1 text-[#706B62] hover:text-[#171614]">
                <XCircle className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs">
              <p className="text-[#4D4942] leading-relaxed">
                Le visa simulé concerne l’exemple <strong className="text-[#171614]">{selectedDossier.id}</strong>.
              </p>
              <div className="p-3 bg-[#F4F1EA] rounded-[2px] border border-[#DDD7CB] font-mono text-[11px] text-[#4D4942]">
                Signataire : {delegationInfo?.active ? delegationInfo.delegate : 'Camille Rivel · Maire de Keravel-sur-Rive'}
              </div>
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#DDD7CB]">
                <Button variant="outline" size="sm" onClick={() => setIsSignConfirmModalOpen(false)} className="rounded-[4px] border-[#DDD7CB]">
                  Annuler
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setIsSignConfirmModalOpen(false);
                    handleValidateAndSign();
                  }}
                  className="bg-[#16379E] hover:bg-[#122c7f] text-[#FCFBF8] rounded-[4px] font-medium"
                >
                  Confirmer la simulation
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rejection Modal (Refuser le dossier) */}
      {canSimulateSignature && isRejectModalOpen && selectedDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171614]/40 animate-in fade-in duration-150">
          <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150 text-[#171614]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-[2px] bg-[#FAF0EE] text-[#A62A22] flex items-center justify-center border border-[#DDD7CB]">
                  <XCircle className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#171614] leading-snug">
                    Refuser et clôturer le dossier
                  </h3>
                  <p className="text-xs text-[#706B62]">
                    Dossier {selectedDossier.id} · {selectedDossier.circuitLabel}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRejectModalOpen(false)}
                className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                  Motif juridique de clôture motivée <span className="text-[#A62A22]">*</span>
                </label>
                <textarea
                  value={rejectMotif}
                  onChange={(e) => setRejectMotif(e.target.value)}
                  placeholder="Ex : Pièces justificatives non conformes au PLU / Crédits budgétaires épuisés..."
                  className="w-full h-24 p-2.5 text-xs bg-[#FFFFFF] border border-[#DDD7CB] rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#A62A22] resize-none text-[#171614] font-sans"
                />
                <p className="text-[11px] text-[#706B62]">
                  Le motif sera visible dans l’historique de cette simulation.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsRejectModalOpen(false)}
                className="text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] hover:bg-[#ECE7DC] cursor-pointer rounded-[4px]"
              >
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!rejectMotif.trim()}
                onClick={handleConfirmReject}
                className="text-xs bg-[#A62A22] text-[#FFFFFF] hover:bg-[#8B221B] cursor-pointer rounded-[4px] font-medium"
              >
                Confirmer le refus
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Mode Parapheur (Traitement en rafale) */}
      {canSimulateSignature && isParapheurModeOpen && (
        <div className="fixed inset-0 z-50 bg-[#171614]/40 flex flex-col justify-between p-3 sm:p-6 animate-in fade-in duration-150">
          <div className="w-full max-w-5xl mx-auto bg-[#FCFBF8] border border-[#DDD7CB] rounded-[6px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] flex flex-col overflow-hidden max-h-[92vh] text-[#171614]">
            {/* Parapheur Header */}
            <div className="px-6 py-4 border-b border-[#DDD7CB] flex items-center justify-between bg-[#FCFBF8]">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-[2px] bg-[#171614] text-[#FCFBF8] flex items-center justify-center font-bold text-xs">
                  <Play className="w-3.5 h-3.5 fill-current" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-semibold text-[#171614]">
                      Mode Parapheur · Traitement en rafale
                    </h2>
                    <span className="px-2 py-0.5 rounded-[2px] text-[11px] font-mono bg-[#ECE7DC] text-[#171614] border border-[#DDD7CB]">
                      Dossier {Math.min(parapheurIndex + 1, pendingDossiers.length)} sur {pendingDossiers.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#706B62]">
                    Raccourcis clavier : [V] Viser · [R] Renvoyer · [&rarr;] Suivant · [Échap] Quitter
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsParapheurModeOpen(false)}
                className="p-1 rounded-[2px] text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] transition-colors cursor-pointer"
                title="Fermer le mode parapheur"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Parapheur Content */}
            {pendingDossiers.length === 0 || parapheurIndex >= pendingDossiers.length ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#FCFBF8] border border-[#DDD7CB] text-[#1E5A3B] mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-[#171614]">
                  Tous les dossiers ont été visés !
                </h3>
                <p className="text-xs text-[#706B62] max-w-sm mx-auto">
                  Vous avez parcouru les dossiers de recette.
                </p>
                <Button
                  onClick={() => setIsParapheurModeOpen(false)}
                  className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium px-4 py-2 rounded-[4px]"
                >
                  Revenir à la liste
                </Button>
              </div>
            ) : (
              (() => {
                const cur = pendingDossiers[parapheurIndex];
                return (
                  <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#F4F1EA]">
                    {/* Upper row: ID, title, applicant */}
                    <div className="p-4 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs font-medium text-[#16379E] bg-[#EEF1FA] px-2 py-0.5 rounded-[2px] border border-[#DDD7CB]">
                            {cur.id}
                          </span>
                          <span className="text-xs font-semibold text-[#171614]">{cur.circuitLabel}</span>
                          <span className="text-xs text-[#DDD7CB]">·</span>
                          <span className="text-xs text-[#4D4942] font-medium">{cur.applicant}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[#171614] leading-snug">{cur.title}</h3>
                      </div>
                      <div className="shrink-0 flex items-center gap-1.5 font-mono text-xs font-medium text-[#945A14] bg-[#FCFBF8] border border-[#DDD7CB] px-3 py-1.5 rounded-[2px]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{cur.slaDeadline}</span>
                      </div>
                    </div>

                    {/* Document Preview & Text */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-8 p-6 rounded-[2px] bg-[#FFFFFF] border border-[#DDD7CB] space-y-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62]">
                          Extrait officiel de l’acte municipal
                        </span>
                        <div className="p-4 rounded-[2px] bg-[#FFFFFF] text-xs text-[#171614] font-serif leading-relaxed max-h-64 overflow-y-auto whitespace-pre-line border-t border-[#DDD7CB]">
                          {cur.documentExcerpt || cur.previewArticle || "ARTICLE 1ER : La circulation des véhicules sera temporairement alternée par feux tricolores du 24 au 28 novembre 2026, au droit du chantier Rue des Ajoncs.\n\nARTICLE 2 : La vitesse maximale autorisée est abaissée à 30 km/h aux abords directs de la zone de travaux.\n\nARTICLE 3 : Ce texte illustre un circuit fictif."}
                        </div>
                      </div>

                      <div className="md:col-span-4 space-y-3">
                        <div className="p-4 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] space-y-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#706B62] block">
                            Pièces jointes
                          </span>
                          {cur.documents.map((doc, idx) => (
                            <div key={idx} className="p-2 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-xs flex items-center justify-between">
                              <span className="truncate font-medium text-[#171614] text-[11px]">{doc.name}</span>
                              <span className="text-[10px] font-mono text-[#706B62]">{doc.size}</span>
                            </div>
                          ))}
                        </div>

                        <div className="p-3.5 rounded-[2px] bg-[#FCFBF8] border border-[#DDD7CB] text-[11px] text-[#171614] space-y-1">
                          <span className="font-semibold block">Conformité réglementaire</span>
                          <p className="text-[10px] text-[#4D4942] leading-relaxed">
                            Exemple de visa avant validation.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="pt-4 border-t border-[#DDD7CB] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setParapheurIndex(prev => Math.max(0, prev - 1))}
                          disabled={parapheurIndex === 0}
                          className="text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] rounded-[4px]"
                        >
                          Précédent
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setParapheurIndex(prev => Math.min(pendingDossiers.length - 1, prev + 1))}
                          disabled={parapheurIndex >= pendingDossiers.length - 1}
                          className="text-xs bg-[#FCFBF8] border-[#DDD7CB] text-[#171614] rounded-[4px]"
                        >
                          Dossier suivant [&rarr;]
                        </Button>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            selectDossier(cur.id);
                            setIsParapheurModeOpen(false);
                            setIsRollbackModalOpen(true);
                          }}
                          className="border-[#DDD7CB] bg-[#FCFBF8] text-[#945A14] hover:bg-[#ECE7DC] text-xs font-medium rounded-[4px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />
                          <span>Renvoyer [R]</span>
                        </Button>

                        <Button
                          size="sm"
                          onClick={() => {
                            onUpdateDossier({
                              ...cur,
                              status: 'signed',
                              currentStepIndex: cur.steps.length - 1
                            });
                            toast.info(`Visa simulé pour ${cur.id}.`);
                            setParapheurIndex(prev => prev + 1);
                          }}
                          className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] font-medium text-xs px-4 rounded-[4px]"
                        >
                          <CheckCircle2 className="w-4 h-4 mr-1.5" />
                          <span>Simuler le visa et passer au suivant [V]</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Modale d'Anonymisation RGPD (Ordonnance 2021-1310) */}
      {canSimulateSignature && selectedDossier && isAnonymizationModalOpen && (
        <AnonymizationModal
          isOpen={isAnonymizationModalOpen}
          onClose={() => setIsAnonymizationModalOpen(false)}
          dossier={selectedDossier}
        />
      )}

      {/* Modale Aide-mémoire Raccourcis Clavier (?) */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      {/* Modale Affichage Légal & QR Code */}
      {canSimulateSignature && selectedDossier && isQrCodeModalOpen && (
        <QrCodeModal
          isOpen={isQrCodeModalOpen}
          onClose={() => setIsQrCodeModalOpen(false)}
          actRef={selectedDossier.id}
          actTitle={selectedDossier.title}
        />
      )}
    </div>
  );
}
