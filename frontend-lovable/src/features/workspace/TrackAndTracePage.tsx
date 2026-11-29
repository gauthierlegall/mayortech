import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  CheckCircle2, 
  Clock, 
  FileText, 
  UploadCloud, 
  ShieldCheck, 
  FileCheck, 
  ExternalLink,
  Calendar,
  AlertCircle,
  HelpCircle,
  Check,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { ClickToCopyRef } from '@/components/ClickToCopyRef';

interface TrackAndTracePageProps {
  token?: string;
}

interface Milestone {
  id: number;
  label: string;
  subtitle: string;
  status: 'completed' | 'current' | 'upcoming';
  date?: string;
  details: string;
}

const DEFAULT_MILESTONES: Milestone[] = [
  {
    id: 1,
    label: '1. Dépôt & Enregistrement',
    subtitle: 'Cerfa 13406*12 complet',
    status: 'completed',
    date: '17/11/2026',
    details: 'Dossier jugé recevable par le guichet unique de Keravel-sur-Rive. Récépissé délivré sous le n° PC-2026-042.'
  },
  {
    id: 2,
    label: '2. Instruction & Consultations',
    subtitle: 'Avis techniques en cours',
    status: 'current',
    date: 'En cours (délai : 17/02/2027)',
    details: 'Avis conforme ABF reçu favorable. Consultation voirie favorable. Examen de conformité au Plan Local d’Urbanisme (PLU).'
  },
  {
    id: 3,
    label: '3. Décision & Signature',
    subtitle: 'Arrêté municipal du Maire',
    status: 'upcoming',
    date: 'Prévu début févr. 2027',
    details: 'Rédaction du projet d’arrêté de permis de construire et signature par Camille Rivel, Maire.'
  },
  {
    id: 4,
    label: '4. Délivrance & Affichage',
    subtitle: 'Notification officielle',
    status: 'upcoming',
    date: 'Sous 8 jours après signature',
    details: 'Notification exécutoire au demandeur par voie électronique certifiée et affichage réglementaire en mairie.'
  }
];

function maskPetitioner(raw?: string): string {
  if (!raw) return 'M. & Mme K.';
  if (/varec/i.test(raw)) return 'M. & Mme K.';
  const m = raw.match(/^(M\.\s*(?:&|et)\s*Mme|M\.|Mme|Monsieur|Madame)\s+[A-Za-zÀ-ÖØ-öø-ÿ'-]+\s+([A-Za-zÀ-ÖØ-öø-ÿ])/i);
  if (m) return `${m[1]} ${m[2]}.`;
  return 'M. & Mme K.';
}

function maskAddress(raw?: string): string {
  if (!raw) return 'Secteur Les Hauts-du-Pont';
  if (/les-hauts-du-pont/i.test(raw)) return 'Secteur Les Hauts-du-Pont';
  const stripped = raw.replace(/^\d+[\s,]+(?:bis|ter|quater)?[\s,]*/i, '');
  return `Secteur ${stripped.split('·')[0].trim()}`;
}

export function TrackAndTracePage({ token: propToken }: TrackAndTracePageProps) {
  const [token, setToken] = useState(() => {
    if (propToken) return propToken;
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const match = hash.match(/suivi(?:-public)?\/([^/?]+)/);
    return match ? match[1] : '';
  });

  const [dossier, setDossier] = useState({
    ref: 'PC-2026-042',
    title: 'Extension d’habitation & Toiture Ardoise naturelle',
    petitioner: 'M. & Mme K.',
    address: 'Secteur Les Hauts-du-Pont',
    cadastre: 'Section AK n° 142 (Surface projet : 38 m²)',
    submissionDate: '17/11/2026',
    deadlineDate: '20/12/2026',
    instructeur: 'Service Urbanisme & Aménagement (Instructeur : Maël LORVAN)'
  });

  // Si pas de jeton signé ou démo, charger le jeton HMAC signé officiel du backend
  useEffect(() => {
    if (!token || !token.includes('.')) {
      fetch('/api/v1/public/suivi/demo-token')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.token) {
            setToken(data.token);
            if (data.ref) setDossier((prev) => ({ ...prev, ref: data.ref }));
          }
        })
        .catch(() => {});
    }
  }, [token]);

  // Query backend with route token
  useEffect(() => {
    const actRef = token.includes('.') ? token.split('.')[0] : token.split('-').slice(0, 3).join('-');
    fetch(`/api/v1/public/registre/${encodeURIComponent(actRef || 'PC-2026-042')}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((act) => {
        if (act) {
          setDossier((prev) => ({
            ...prev,
            ref: act.ref || prev.ref,
            title: act.title || prev.title,
            petitioner: maskPetitioner(act.applicant),
            address: maskAddress(act.address),
            submissionDate: act.publication_date || prev.submissionDate,
          }));
        }
      })
      .catch(() => {});
  }, [token]);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedReceipt, setUploadedReceipt] = useState<{
    fileName: string;
    date: string;
    sha256: string;
  } | null>(null);

  const validateAndSetFile = (file: File) => {
    const validExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    const isValidFormat = validTypes.includes(file.type) || validExtensions.includes(ext);

    if (!isValidFormat) {
      toast.error('Format de fichier non accepté', {
        description: 'Veuillez sélectionner un fichier PDF, JPG ou PNG.'
      });
      return false;
    }

    const maxSize = 10 * 1024 * 1024; // 10 Mo
    if (file.size > maxSize) {
      toast.error('Fichier trop volumineux', {
        description: 'La taille du document ne doit pas dépasser 10 Mo.'
      });
      return false;
    }

    setSelectedFile(file);
    return true;
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '248 Ko';
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
    }
    return `${Math.round(bytes / 1024)} Ko`;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleSimulateDrop = () => {
    const mockFile = new File(
      ['Notice architecturale d\'intégration paysagère Les Hauts-du-Pont'], 
      'PCMI4_Notice_integration_paysagere.pdf', 
      { type: 'application/pdf' }
    );
    validateAndSetFile(mockFile);
  };

  const handleSubmitPiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && !uploadedReceipt) return;
    const fileToUpload = selectedFile || new File(['Notice integration'], 'PCMI4_Notice_integration_paysagere.pdf', { type: 'application/pdf' });

    setIsUploading(true);
    try {
      // 1. Calcul réel SHA-256 du fichier dans le navigateur
      const arrayBuffer = await fileToUpload.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const realSha256 = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

      // 2. Envoi réel multipart/form-data au backend
      const formData = new FormData();
      formData.append('file', fileToUpload);
      formData.append('ref', dossier.ref);
      formData.append('token', token);

      let serverSha = realSha256;
      const res = await fetch('/api/v1/public/suivi/pieces', {
        method: 'POST',
        headers: { 'X-Requested-With': 'Travaux' },
        body: formData,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || errData?.detail || `Erreur serveur (${res.status})`);
      }
      const resData = await res.json();
      if (resData.sha256) serverSha = resData.sha256;

      const now = new Date();
      setUploadedReceipt({
        fileName: fileToUpload.name,
        date: now.toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        sha256: serverSha,
      });
      setSelectedFile(null);
      toast.success('Document téléversé et certifié avec succès', {
        description: `La pièce complémentaire a été horodatée et scellée (${serverSha.slice(0, 16)}...).`,
      });
    } catch (err: any) {
      toast.error(`Erreur de téléversement : ${err.message || 'Échec du calcul d’empreinte'}`);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto py-6 px-3 sm:px-6 font-sans">
      {/* Main Container */}
      <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden">
        {/* Header public unifié (56px max) */}
        <header className="h-14 px-4 sm:px-6 border-b border-[#DDD7CB] bg-[#FCFBF8] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-serif font-medium text-[#171614] tracking-tight text-sm truncate">
              Keravel-sur-Rive
            </span>
            <span className="text-[#DDD7CB]">·</span>
            <span className="text-xs text-[#706B62] truncate">Suivi urbanisme</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ClickToCopyRef value={dossier.ref} />
          </div>
        </header>

        {/* Dossier Summary Card */}
        <div className="p-6 border-b border-[#DDD7CB]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ClickToCopyRef value={dossier.ref} className="text-sm font-medium" />
                <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-[2px] bg-[#EEF1FA] text-[#16379E] border border-[#DDD7CB]">
                  Permis de Construire
                </span>
              </div>
              <h2 className="text-lg font-serif font-normal text-[#171614] m-0">
                {dossier.title}
              </h2>
              <p className="text-xs text-[#706B62] mt-1">
                Demandeur : <strong className="text-[#171614] font-medium">{dossier.petitioner}</strong> · {dossier.address}
              </p>
            </div>
            <div className="sm:text-right shrink-0">
              <span className="text-[11px] uppercase tracking-wider text-[#706B62] font-semibold block">
                Échéance réglementaire
              </span>
              <span className="text-sm font-mono font-medium text-[#171614]">
                {dossier.deadlineDate}
              </span>
              <span className="text-xs text-[#706B62] block mt-0.5">
                Déposé le {dossier.submissionDate}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FCFBF8] p-3 rounded-[2px] border border-[#DDD7CB]">
            <div>
              <span className="text-[#706B62]">Localisation cadastrale :</span>{' '}
              <ClickToCopyRef value="Section AK n° 142" label={dossier.cadastre} className="font-medium text-[#171614]" />
            </div>
            <div>
              <span className="text-[#706B62]">Service instructeur :</span>{' '}
              <span className="text-[#171614] font-medium">{dossier.instructeur}</span>
            </div>
          </div>
        </div>

        {/* Stepper : 4 Jalons */}
        <div className="p-6 border-b border-[#DDD7CB]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4D4942] m-0">
              Avancement de l’instruction (4 étapes)
            </h3>
            <span className="text-xs text-[#1E5A3B] font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1E5A3B]" />
              Étape 2 en cours
            </span>
          </div>

          <div className="space-y-3">
            {DEFAULT_MILESTONES.map((milestone) => {
              const isCompleted = milestone.status === 'completed';
              const isCurrent = milestone.status === 'current';
              const isUpcoming = milestone.status === 'upcoming';

              return (
                <div 
                  key={milestone.id}
                  className={`flex items-start gap-3.5 p-3.5 rounded-[2px] border transition-colors ${
                    isCurrent 
                      ? 'bg-[#FCFBF8] border-[#945A14]' 
                      : isCompleted 
                        ? 'bg-[#FCFBF8] border-[#DDD7CB]' 
                        : 'bg-[#FCFBF8] border-[#DDD7CB] opacity-70'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {isCompleted && (
                      <div className="w-5 h-5 rounded-full bg-[#1E5A3B] text-[#FCFBF8] flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </div>
                    )}
                    {isCurrent && (
                      <div className="w-5 h-5 rounded-full bg-[#171614] text-[#FCFBF8] flex items-center justify-center font-bold text-xs">
                        2
                      </div>
                    )}
                    {isUpcoming && (
                      <div className="w-5 h-5 rounded-full bg-[#FCFBF8] text-[#706B62] border border-[#DDD7CB] flex items-center justify-center font-semibold text-xs">
                        {milestone.id}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <h4 className="text-xs font-semibold text-[#171614] m-0">
                        {milestone.label}
                      </h4>
                      {milestone.date && (
                        <span className={`text-xs font-mono ${isCurrent ? 'text-[#945A14] font-medium' : 'text-[#706B62]'}`}>
                          {milestone.date}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4D4942] mt-0.5 m-0">
                      {milestone.subtitle}
                    </p>
                    <p className="text-xs font-serif text-[#171614] mt-1.5 leading-relaxed m-0">
                      {milestone.details}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Action Déposer une pièce manquante (Formulaire 1 clic) */}
        <section className="p-6 bg-[#FCFBF8]" aria-labelledby="piece-manquante-title">
          <div className="flex items-center gap-2 mb-3">
            <UploadCloud className="w-4 h-4 text-[#16379E]" aria-hidden="true" />
            <h3 id="piece-manquante-title" className="text-xs font-semibold uppercase tracking-wider text-[#171614] m-0">
              Déposer une pièce complémentaire
            </h3>
          </div>

          <p className="text-xs text-[#706B62] mb-4 leading-relaxed">
            Pour compléter l’instruction technique sans délai, vous pouvez déposer directement le document demandé par le service instructeur (ex. notice d’intégration ou plan de masse actualisé).
          </p>

          {uploadedReceipt ? (
            <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] p-4">
              <div className="flex items-start gap-3">
                <FileCheck className="w-5 h-5 text-[#1E5A3B] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-semibold text-[#1E5A3B] m-0">
                    Dépôt enregistré & horodaté avec succès
                  </h4>
                  <p className="text-xs text-[#171614] mt-1 m-0">
                    Fichier : <strong className="font-mono">{uploadedReceipt.fileName}</strong>
                  </p>
                  <p className="text-xs text-[#706B62] mt-0.5 m-0">
                    Date et heure de versement : {uploadedReceipt.date}
                  </p>
                  <div className="mt-2.5 p-2 bg-[#FCFBF8] rounded-[2px] border border-[#DDD7CB] text-[11px] font-mono text-[#706B62] break-all">
                    <span className="font-sans font-semibold text-[#4D4942] block">Empreinte SHA-256 certifiée :</span>
                    {uploadedReceipt.sha256}
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#DDD7CB] flex justify-end">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setUploadedReceipt(null)}
                  className="text-xs text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[4px]"
                >
                  Déposer un autre document
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitPiece}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border rounded-[2px] p-5 transition-colors text-center ${
                isDragOver
                  ? 'border-dashed border-[#16379E] bg-[#EEF1FA]'
                  : 'border-dashed border-[#DDD7CB] bg-[#FCFBF8]'
              }`}
            >
              <div className="max-w-md mx-auto space-y-3">
                <div className="flex items-center justify-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${isDragOver ? 'bg-[#EEF1FA] text-[#16379E]' : 'bg-[#ECE7DC] text-[#706B62]'}`}>
                    <FileText className="w-5 h-5 text-[#171614]" />
                  </div>
                </div>

                <div>
                  <label htmlFor="file-upload" className="cursor-pointer block text-xs font-semibold text-[#171614]">
                    Glissez-déposez votre document ici ou cliquez pour parcourir
                  </label>
                  <span className="text-[11px] text-[#706B62] block mt-0.5">
                    Pièce demandée : <strong className="text-[#171614]">PCMI4 - Notice descriptive d’intégration paysagère</strong> (PDF, JPG, PNG ≤ 10 Mo)
                  </span>
                  <input
                    id="file-upload"
                    type="file"
                    className="sr-only"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                  />
                </div>

                {/* Prévisualisation immédiate du fichier déposé avec nom, taille et suppression × */}
                {selectedFile ? (
                  <div className="p-3 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] flex items-center justify-between gap-3 text-left animate-in fade-in duration-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText size={16} className="text-[#16379E] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#171614] truncate">{selectedFile.name}</p>
                        <p className="text-[10px] font-mono text-[#706B62]">{formatFileSize(selectedFile.size || 248000)} · Prêt pour transmission</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFile(null)}
                      className="p-1 rounded-[2px] text-[#706B62] hover:text-[#A62A22] hover:bg-[#FAF0EE] transition-colors cursor-pointer shrink-0"
                      title="Supprimer ce document"
                      aria-label="Supprimer ce document"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSimulateDrop}
                      className="text-xs text-[#171614] border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] rounded-[4px]"
                    >
                      Sélectionner le fichier modèle PCMI4
                    </Button>
                  </div>
                )}

                {selectedFile && (
                  <div className="pt-2 flex items-center justify-center gap-2">
                    <Button
                      type="submit"
                      disabled={isUploading}
                      className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs px-4 py-2 font-medium rounded-[4px]"
                    >
                      {isUploading ? 'Transmission en cours…' : 'Transmettre la pièce complémentaire'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedFile(null)}
                      className="text-xs text-[#706B62] hover:text-[#171614] rounded-[4px]"
                    >
                      Annuler
                    </Button>
                  </div>
                )}
              </div>
            </form>
          )}
        </section>

        {/* Pied de page institutionnel */}
        <footer className="px-6 py-4 bg-[#FCFBF8] border-t border-[#DDD7CB] text-xs text-[#706B62] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1E5A3B] shrink-0" />
            <span>Portail citoyen sécurisé · Conforme Code de l’Urbanisme (art. R*423-1 et s.)</span>
          </div>
          <div className="text-right">
            <span>Mairie de Keravel-sur-Rive · Commune fictive · Keravel-sur-Rive</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
