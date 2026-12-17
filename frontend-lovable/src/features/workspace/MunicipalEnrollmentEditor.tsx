import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {ArrowUp, Bot, FileText, Globe2, Loader2, Paperclip} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle} from '@/components/ui/dialog';
import {documentBase64, municipalEnrollmentApi as api} from './municipal-enrollment-api';
import {latestEnrollment, type EnrollmentDecision, type EnrollmentItemCorrection, type EnrollmentState} from './municipal-enrollment-model';
import {MunicipalEnrollmentReview} from './MunicipalEnrollmentReview';
import './municipal-enrollment.css';

type EnrollmentOperation = 'message' | 'document' | 'draft' | 'review' | 'publish' | 'reopen';
const operationText:Record<EnrollmentOperation,string> = {
  message:'Réponse en cours…', document:'Lecture du document…', draft:'Préparation du brouillon…',
  review:'Validation de la décision…', publish:'Publication en cours…', reopen:'Réouverture de la configuration…',
};
const acceptedFiles = new Set(['pdf', 'docx', 'xlsx', 'csv', 'txt']);
const fileLimit = 2_000_000;
const errorMessage = (cause:unknown) => cause instanceof Error ? cause.message : 'L’opération a échoué. Réessayez.';
function conflicted(cause:unknown) {
  if (typeof cause !== 'object' || cause === null || !('detail' in cause)) return false;
  const detail = cause.detail;
  return typeof detail === 'object' && detail !== null && 'code' in detail && detail.code === 'stale_revision';
}

export function MunicipalEnrollmentEditor({onPublished}:{onPublished:()=>Promise<void>}) {
  const [state, setState] = useState<EnrollmentState | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<EnrollmentOperation | null>(null);
  const [error, setError] = useState('');
  const [researchError, setResearchError] = useState('');
  const [researchAttempt, setResearchAttempt] = useState(0);
  const [researchLoading, setResearchLoading] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const alive = useRef(true);
  const operation = useRef<EnrollmentOperation | null>(null);
  const attemptedResearch = useRef('');
  const log = useRef<HTMLDivElement>(null);

  const accept = useCallback((incoming:EnrollmentState) => {
    if (alive.current) setState(current => latestEnrollment(current, incoming));
  }, []);
  const load = useCallback(async () => {
    try { accept(await api.get()); }
    catch (cause) { if (alive.current) setError(errorMessage(cause)); }
  }, [accept]);
  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
  }, [load]);
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [state?.messages.length, busy]);

  const municipality = state?.commune?.code ?? state?.commune?.name;
  useEffect(() => {
    if (!municipality || !state || state.stage === 'published') return;
    if (state.research !== 'pending' && researchAttempt === 0) return;
    const key = `${municipality}:${researchAttempt}`;
    if (attemptedResearch.current === key) return;
    attemptedResearch.current = key;
    setResearchError('');
    setResearchLoading(true);
    async function research(revision:number) {
      try {
        const result = await api.research(revision);
        const resolved = result.commune?.code ?? result.commune?.name;
        if (resolved) attemptedResearch.current = `${resolved}:${researchAttempt}`;
        accept(result);
      } catch (cause) {
        if (!alive.current) return;
        if (conflicted(cause)) await load();
        if (alive.current) setResearchError('La recherche a été interrompue. Vous pouvez la relancer pendant l’entretien.');
      } finally {
        if (alive.current) setResearchLoading(false);
      }
    }
    void research(state.revision);
  }, [accept, load, municipality, researchAttempt, state]);

  async function run(kind:EnrollmentOperation, request:(revision:number) => Promise<EnrollmentState>) {
    if (!state || operation.current) return false;
    operation.current = kind;
    setBusy(kind);
    setError('');
    try {
      accept(await request(state.revision));
      return true;
    } catch (cause) {
      if (alive.current && conflicted(cause)) {
        await load();
        if (alive.current) setError('Le brouillon a été actualisé. Vérifiez les changements puis réessayez.');
      } else if (alive.current) {
        setError(errorMessage(cause));
      }
      return false;
    } finally {
      operation.current = null;
      if (alive.current) setBusy(null);
    }
  }

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const answer = text.trim();
    if (!answer) return;
    const sent = await run('message', revision => api.message(revision, answer));
    if (sent && alive.current) setText(current => current.trim() === answer ? '' : current);
  }

  async function selectFile(event:ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const suffix = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!acceptedFiles.has(suffix) || file.size === 0 || file.size > fileLimit) {
      setError('Choisissez un fichier PDF, Word, Excel, CSV ou TXT non vide de 2 Mo maximum.');
      return;
    }
    await run('document', async revision => api.upload(revision, file.name, await documentBase64(file)));
  }

  const decide = (id:string, decision:EnrollmentDecision, changes?:Partial<EnrollmentItemCorrection>) =>
    run('review', revision => api.review(revision, id, decision, changes));

  if (!state) return <div className="muni-enroll__loading">
    {error ? <><p className="muni-enroll__error" role="alert">{error}</p>
      <Button variant="outline" onClick={() => {setError(''); void load();}}>Réessayer</Button></> :
      <p role="status">Ouverture de l’entretien…</p>}
  </div>;

  const published = state.stage === 'published';
  const documents = state.sources.filter(source => source.kind === 'document');
  const researching = researchLoading || (state.research === 'pending' && !researchError);
  const researchFailed = !state.commune?.fictional && (state.research === 'unavailable' || Boolean(researchError));
  const publicCount = state.sources.filter(source => source.kind === 'web').length;
  const canRetryResearch = !published && !researching && (researchFailed ||
    (state.research === 'ready' && state.commune?.code && publicCount < 3));

  return <>
    {error && !publishOpen && <p className="muni-enroll__error" role="alert">{error}</p>}
    <div className="muni-enroll__layout">
      <section className="muni-enroll__panel muni-enroll__chat" aria-label="Entretien avec l’assistant">
        <header className="muni-enroll__panel-head">
          <h3>Entretien</h3>
          {municipality && <p>{state.commune?.name}</p>}
        </header>
        {(researching || researchFailed || (state.research === 'ready' && publicCount > 0)) &&
          <div className="muni-enroll__research" role="status">
            {researching ? <Loader2 className="muni-enroll__spinner" size={15} aria-hidden="true"/> : <Globe2 size={15} aria-hidden="true"/>}
            <span>{researching ? 'Recherche de sources publiques…' : researchFailed ? researchError || 'Sources publiques indisponibles pour cette commune.' : `${publicCount} source${publicCount > 1 ? 's' : ''} publique${publicCount > 1 ? 's' : ''}`}</span>
            {canRetryResearch && <button type="button" onClick={() => setResearchAttempt(attempt => attempt + 1)}>Relancer</button>}
          </div>}
        <div className="muni-enroll__messages" ref={log} role="log" aria-label="Conversation" aria-relevant="additions text">
          {state.messages.map((message, index) => <div key={index} className="muni-enroll__message" data-role={message.role}>
            {message.role === 'assistant' && <span className="muni-enroll__avatar"><Bot size={17} aria-hidden="true"/></span>}
            <div><span className="sr-only">{message.role === 'assistant' ? 'Assistant' : 'Vous'}</span><p>{message.text}</p></div>
          </div>)}
          {state.commune_choices.length > 0 && !published && <div className="muni-enroll__choices" role="group" aria-label="Communes proposées">
            {state.commune_choices.map(choice => <Button key={choice.code} size="sm" variant="outline" disabled={Boolean(busy)}
              onClick={() => void run('message', revision => api.message(revision, choice.name, choice.code))}>
              {choice.name} <span>({choice.department || choice.code})</span>
            </Button>)}
          </div>}
        </div>
        {documents.length > 0 && <ul className="muni-enroll__documents" aria-label="Pièces jointes">
          {documents.map(document => <li key={document.id}><FileText size={14} aria-hidden="true"/>{document.title}</li>)}
        </ul>}
        {!published && <form className="muni-enroll__composer" onSubmit={event => void send(event)}>
          <label htmlFor="municipal-enrollment-response" className="sr-only">Votre réponse</label>
          <textarea id="municipal-enrollment-response" value={text} placeholder="Votre réponse…" rows={2} maxLength={2000}
            onChange={event => setText(event.target.value)} onKeyDown={event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!busy && text.trim()) event.currentTarget.form?.requestSubmit();
            }}/>
          <div className="muni-enroll__composer-actions">
            <label className={`muni-enroll__file${busy ? ' is-disabled' : ''}`}>
              <Paperclip size={17} aria-hidden="true"/>Joindre un document
              <input aria-label="Joindre un document" className="sr-only" type="file" accept=".pdf,.docx,.xlsx,.csv,.txt"
                disabled={Boolean(busy)} onChange={event => void selectFile(event)}/>
            </label>
            <Button type="submit" size="sm" disabled={Boolean(busy) || !text.trim()}><ArrowUp size={16} aria-hidden="true"/>Envoyer</Button>
          </div>
        </form>}
        {busy && <p className="muni-enroll__working" role="status">{operationText[busy]}</p>}
        {state.commune && !published && <div className="muni-enroll__prepare">
          <Button size="sm" variant="outline" type="button" disabled={Boolean(busy)} onClick={() => void run('draft', api.draft)}>
            {state.stage === 'review' ? 'Actualiser les propositions' : 'Préparer le brouillon'}
          </Button>
        </div>}
      </section>
      <MunicipalEnrollmentReview state={state} busy={Boolean(busy)} researching={researchLoading || state.research === 'pending'}
        onReview={decide} onPublish={() => {setError(''); setPublishOpen(true);}} onReopen={() => void run('reopen', api.reopen)}/>
    </div>
    <Dialog open={publishOpen} onOpenChange={open => {if (busy !== 'publish') setPublishOpen(open);}}>
      <DialogContent>
        <DialogTitle>Publier la configuration</DialogTitle>
        <DialogDescription>Les membres pourront consulter les intitulés et les rattachements de l’organigramme. Les propositions de circuits et d’accès restent réservées à l’administration.</DialogDescription>
        {error && <p className="muni-enroll__error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={Boolean(busy)} onClick={() => setPublishOpen(false)}>Annuler</Button>
          <Button disabled={Boolean(busy)} onClick={() => void run('publish', api.publish).then(ok => {
            if (!ok || !alive.current) return;
            setPublishOpen(false);
            void onPublished().catch(() => undefined);
          })}>
            {busy === 'publish' ? 'Publication…' : 'Publier'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
