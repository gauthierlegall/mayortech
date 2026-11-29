import {useEffect, useRef, useState} from 'react';
import {Sheet} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {formatDate} from './model';
import {registerPreserver} from './panel-lifecycle';

const maximumBytes = 2_000_000;
type WorkbookPayload = {filename: string; content_base64: string};
const fieldLabels = {
  reference: 'Référence', location: 'Lieu', contractor: 'Entreprise', service_owner: 'Responsable',
  category: 'Catégorie', status: 'Statut', priority: 'Priorité', requester: 'Demandeur',
  request_date: 'Date de la demande', estimated_cost: 'Montant estimé', actual_cost: 'Montant réel',
  notes: 'Notes', observation: 'Observation',
};
type WorkbookValues = {name: string; deadline?: string} & Partial<Record<keyof typeof fieldLabels, string | number>>;
type WorkbookRow = {sheet: string; row: number; values: WorkbookValues};
type WorkbookPreview = {sha256: string; rows: WorkbookRow[]; warnings: string[]};
type WorkbookReceipt = {created: number; skipped: number};

async function readWorkbook(file: File): Promise<WorkbookPayload> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.size !== bytes.byteLength || bytes.length === 0 || bytes.length > maximumBytes) {
    throw Error('Sélectionnez à nouveau un classeur de 2 Mo maximum.');
  }
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return {filename: file.name, content_base64: btoa(binary)};
}

export function WorkbookImport() {
  const {api, bootstrap, session, refresh} = useWorkspace();
  const identity = session?.actor;
  if (session?.authenticated !== true || session?.auth_required !== true || session?.public_demo === true ||
      bootstrap?.access?.workbook_import !== true ||
      bootstrap?.permissions?.organization?.write !== true) return null;
  return <WorkbookImportDialog key={JSON.stringify([identity?.tenant_id, identity?.actor_id])}
    api={api} refresh={refresh} />;
}

function WorkbookImportDialog({api, refresh}: {
  api: {
    previewWorkbook: (payload: WorkbookPayload, signal: AbortSignal) => Promise<WorkbookPreview>;
    confirmWorkbook: (payload: WorkbookPayload & {expected_sha256: string}, signal: AbortSignal) => Promise<WorkbookReceipt>;
  };
  refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<WorkbookPreview | null>(null);
  const [receipt, setReceipt] = useState<WorkbookReceipt | null>(null);
  const [busy, setBusy] = useState<'preview' | 'confirm' | 'refresh' | null>(null);
  const [error, setError] = useState('');
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  const approved = useRef<{file: File; payload: WorkbookPayload; sha256: string} | null>(null);

  useEffect(() => {
    const unregister = registerPreserver(() => {
      if (running.current) throw Error('Attendez la fin de l’import avant de changer de page.');
    }, () => running.current !== null);
    return () => {
      running.current?.abort();
      approved.current = null;
      unregister();
    };
  }, []);

  function chooseFile(next: File | null) {
    if (running.current) return;
    approved.current = null;
    setPreview(null);
    setReceipt(null);
    setNeedsRefresh(false);
    const issue = next && (!/^.+\.xlsx$/i.test(next.name) || next.name.length > 180 ||
      /[\\/:\p{Cc}\p{Cf}]/u.test(next.name) || next.size < 1 || next.size > maximumBytes)
      ? 'Choisissez un classeur .xlsx de 2 Mo maximum.' : '';
    setError(issue);
    setFile(issue ? null : next);
    if (issue && input.current) input.current.value = '';
  }

  function changeOpen(next: boolean) {
    if (running.current) return;
    if (!next) chooseFile(null);
    setOpen(next);
  }

  async function run(step: 'preview' | 'confirm' | 'refresh') {
    if (running.current || (step !== 'refresh' && !file) ||
        (step === 'confirm' && (approved.current?.file !== file || !preview?.rows.length))) return;
    const controller = new AbortController();
    running.current = controller;
    setBusy(step);
    setError('');
    let imported = step === 'refresh';
    try {
      if (step === 'preview' && file) {
        const payload = await readWorkbook(file);
        if (controller.signal.aborted) return;
        const data = await api.previewWorkbook(payload, controller.signal);
        if (controller.signal.aborted) return;
        if (!/^[a-f0-9]{64}$/.test(data?.sha256) || !Array.isArray(data.rows) ||
            !data.rows.every(row=>typeof row?.sheet === 'string' && Number.isSafeInteger(row.row) &&
              typeof row.values?.name === 'string') ||
            !Array.isArray(data.warnings) || !data.warnings.every(warning=>typeof warning === 'string')) {
          throw Error('Le serveur n’a pas renvoyé d’aperçu exploitable.');
        }
        approved.current = {file, payload, sha256: data.sha256};
        setPreview(data);
        return;
      }
      if (step === 'confirm') {
        const current = approved.current;
        if (!current) return;
        const result = await api.confirmWorkbook({...current.payload, expected_sha256: current.sha256}, controller.signal);
        if (controller.signal.aborted) return;
        if (!Number.isSafeInteger(result?.created) || result.created < 0 ||
            !Number.isSafeInteger(result?.skipped) || result.skipped < 0) {
          throw Error('Le serveur n’a pas confirmé le décompte de l’import. Vérifiez les dossiers ou relancez le même import.');
        }
        imported = true;
        approved.current = null;
        setFile(null);
        setPreview(null);
        setReceipt(result);
        setNeedsRefresh(true);
        if (input.current) input.current.value = '';
      }
      await refresh();
      if (!controller.signal.aborted) setNeedsRefresh(false);
    } catch (cause) {
      if (!controller.signal.aborted) setError(imported
        ? 'Import confirmé. La liste des dossiers n’a pas pu être actualisée.'
        : cause instanceof Error ? cause.message : 'L’opération n’a pas pu être confirmée.');
    } finally {
      if (running.current === controller) running.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="h-7">
        <Sheet size={14}/><span>Importer Excel</span>
      </Button>
    </DialogTrigger>
    <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
      <DialogTitle>Importer des dossiers depuis Excel</DialogTitle>
      <DialogDescription>Choisissez un classeur .xlsx de 2 Mo maximum et vérifiez les lignes reconnues. Les dossiers sont créés avec un accès restreint. Vous pourrez attribuer leurs accès après l’import.</DialogDescription>
      <form className="form-stack" aria-busy={Boolean(busy)} onSubmit={event=>{event.preventDefault();void run(preview ? 'confirm' : 'preview');}}>
        {!receipt && <label>Classeur de suivi
          <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={Boolean(busy)} onChange={event=>chooseFile(event.target.files?.[0] ?? null)}/>
        </label>}
        {preview && <section className="space-y-2" aria-label="Aperçu du classeur">
          <p role="status">{preview.rows.length} ligne(s) reconnue(s) dans {file?.name}.</p>
          {preview.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5">
            {preview.warnings.map((warning,index)=><li key={index}>{warning}</li>)}
          </ul>}
          {preview.rows.length > 0 && <ul className="max-h-[36dvh] divide-y overflow-y-auto rounded border">
            {preview.rows.map(row=><li key={JSON.stringify([row.sheet,row.row])} className="space-y-1 p-3">
              <strong className="block break-words">{row.values.name}</strong>
              <p className="text-xs">{row.sheet} · Ligne {row.row} · Échéance {formatDate(row.values.deadline,'non renseignée',true)}</p>
              <dl className="text-xs">
                {Object.entries(fieldLabels).map(([key,label])=>{
                  const value=row.values[key as keyof typeof fieldLabels];
                  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
                  return <div key={key} className="grid grid-cols-[minmax(5rem,1fr)_2fr] gap-2">
                    <dt>{label}</dt><dd className="min-w-0 break-words">{key === 'request_date' ? formatDate(String(value),'non renseignée',true) : value}</dd>
                  </div>;
                })}
              </dl>
            </li>)}
          </ul>}
        </section>}
        {receipt && <p role="status">{receipt.created} dossier(s) créé(s) · {receipt.skipped} ligne(s) ignorée(s).</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        {needsRefresh && <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={()=>void run('refresh')}>
          {busy === 'refresh' ? 'Actualisation…' : 'Actualiser les dossiers'}
        </Button>}
        {!receipt && <Button type="submit" disabled={Boolean(busy) || !file || Boolean(preview && !preview.rows.length)}>
          {busy === 'preview' ? 'Lecture du classeur…' : busy === 'confirm' ? 'Vérification de l’import…'
            : preview ? 'Confirmer l’import' : 'Prévisualiser le classeur'}
        </Button>}
        {receipt && !needsRefresh && <Button type="button" onClick={()=>changeOpen(false)}>Fermer</Button>}
      </form>
    </DialogContent>
  </Dialog>;
}
