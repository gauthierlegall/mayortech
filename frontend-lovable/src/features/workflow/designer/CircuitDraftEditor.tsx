import {useEffect, useRef, useState, type FormEvent} from 'react';
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, GitBranch, Play, Plus, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  advanceCircuit, buildCircuitBpmn, circuitDraftIssues, circuitEnd, circuitStepLimit, emptyCircuit, readCircuitDraft,
  reorderCircuitStep, writeCircuitDraft, type CircuitDraft, type CircuitStep,
} from './circuit-draft.mjs';
import './circuit-draft.css';

function tabDraft() {
  try { return readCircuitDraft(window.sessionStorage); } catch { return emptyCircuit(); }
}

function storeDraft(draft: CircuitDraft) {
  try { return writeCircuitDraft(window.sessionStorage, draft); } catch { return false; }
}

export function hasCircuitDraft() {
  const draft = tabDraft();
  return !!draft.name.trim() || draft.steps.length > 0;
}

type RunDecision = 'approve' | 'return';
type RunEntry = {index: number; answer: string; decision?: RunDecision};
type CircuitRun = {index: number; trace: RunEntry[]};

const decisionLabels = {approve: 'Validé', return: 'Retourné pour complément'} as const;

function destinations(draft: CircuitDraft, index: number, selected: string) {
  const forward = draft.steps.slice(index + 1);
  return <>
    {selected && selected !== circuitEnd && !forward.some(step => step.id === selected) &&
      <option value={selected}>Destination à corriger</option>}
    {forward.map((step, offset) => <option key={step.id} value={step.id}>
      {index + offset + 2}. {step.label.trim() || 'Étape sans intitulé'}
    </option>)}
    <option value={circuitEnd}>Terminer le circuit</option>
  </>;
}

export function CircuitDraftEditor({onBack}: {onBack: () => void}) {
  const [draft, setDraft] = useState(tabDraft);
  const [tabAvailable, setTabAvailable] = useState(true);
  const [run, setRun] = useState<CircuitRun | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [showIssues, setShowIssues] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const runHeading = useRef<HTMLHeadingElement>(null);
  const runAnswer = useRef<HTMLTextAreaElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const addStepButton = useRef<HTMLButtonElement>(null);
  const testButton = useRef<HTMLButtonElement>(null);
  const problemList = useRef<HTMLDivElement>(null);
  const issues = showIssues ? circuitDraftIssues(draft) : [];

  useEffect(() => {
    if (run) runHeading.current?.focus();
  }, [run]);

  function save(next: CircuitDraft) {
    setDraft(next);
    setTabAvailable(storeDraft(next));
    setConfirmReset(false);
    setError('');
  }

  function updateStep(id: string, patch: Partial<Omit<CircuitStep, 'id'>>) {
    save({...draft, steps: draft.steps.map(step => step.id === id ? {...step, ...patch} : step)});
  }

  function addStep() {
    if (draft.steps.length >= circuitStepLimit) return;
    const id = window.crypto.randomUUID();
    save({...draft, steps: [...draft.steps, {id, label: '', role: '', question: '', required: false}]});
    requestAnimationFrame(() => document.getElementById('circuit-step-label-' + id)?.focus());
  }

  function removeStep(id: string) {
    const index = draft.steps.findIndex(step => step.id === id);
    const neighbor = draft.steps[index + 1] ?? draft.steps[index - 1];
    save({...draft, steps: draft.steps.filter(step => step.id !== id)});
    requestAnimationFrame(() => {
      if (neighbor) document.getElementById('circuit-step-label-' + neighbor.id)?.focus();
      else addStepButton.current?.focus();
    });
  }

  function setDecision(step: CircuitStep, index: number, enabled: boolean) {
    updateStep(step.id, enabled ? {
      nextId: undefined, decision: {approveTo: step.nextId ?? draft.steps[index + 1]?.id ?? circuitEnd, returnTo: circuitEnd},
    } : {decision: undefined});
    const control = enabled ? 'circuit-approve-to-' : 'circuit-add-decision-';
    requestAnimationFrame(() => document.getElementById(control + step.id)?.focus());
  }

  function completeDraft() {
    if (!circuitDraftIssues(draft).length) return true;
    setShowIssues(true);
    if (!draft.name.trim()) titleField.current?.focus();
    else if (!draft.steps.length) addStepButton.current?.focus();
    else {
      const incomplete = draft.steps.find(step => !step.label.trim() || !step.role.trim());
      if (incomplete) document.getElementById((incomplete.label.trim() ? 'circuit-step-role-' : 'circuit-step-label-') + incomplete.id)?.focus();
      else requestAnimationFrame(() => problemList.current?.focus());
    }
    return false;
  }

  function startRun() {
    if (!completeDraft()) return;
    setError('');
    setAnswer('');
    setRun({index: 0, trace: []});
  }

  function submitStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!run) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const action = submitter instanceof HTMLButtonElement ? submitter.value : '';
    const decision = action === 'approve' || action === 'return' ? action : undefined;
    const result = advanceCircuit(draft, run.index, answer, decision);
    if (!result.ok) {
      setError(result.error);
      if (!answer.trim()) runAnswer.current?.focus();
      return;
    }
    setError('');
    setAnswer('');
    setRun({index: result.next, trace: [...run.trace, {index: run.index, answer: result.answer, decision: result.decision}]});
  }

  function returnToDraft() {
    setError('');
    setRun(null);
    requestAnimationFrame(() => testButton.current?.focus());
  }

  function downloadBpmn() {
    if (!completeDraft()) return;
    const url = URL.createObjectURL(new Blob([buildCircuitBpmn(draft)], {type: 'application/xml;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'circuit-mandat.bpmn';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (run) {
    const step = draft.steps[run.index];
    const hasRoutes = draft.steps.some(item => item.decision || item.nextId);
    return <main className="content circuit-draft">
      <div className="circuit-draft-main circuit-draft-run">
        <Button variant="ghost" size="sm" onClick={returnToDraft}><ArrowLeft aria-hidden="true" />Retour au brouillon</Button>
        <h1>{draft.name.trim()}</h1>
        {step ? <form onSubmit={submitStep} className="circuit-run-card">
          <p className="circuit-draft-meta">Étape {run.trace.length + 1}{!hasRoutes && ` sur ${draft.steps.length}`}</p>
          <h2 tabIndex={-1} ref={runHeading}>{step.label.trim()}</h2>
          <p>Pris en charge par {step.role.trim()}</p>
          {(step.question.trim() || step.decision) && <label>
            <span>{step.question.trim() || 'Motif du retour'}</span>
            <textarea ref={runAnswer} value={answer} onChange={event => {setAnswer(event.target.value); setError('');}} rows={3} maxLength={1000}
              required={step.required && !!step.question.trim()}
              aria-describedby={step.decision ? 'circuit-return-help' : undefined} />
            {step.decision ? <small id="circuit-return-help">Précisez le complément attendu en cas de retour.</small> :
              step.required && <small>Champ obligatoire</small>}
          </label>}
          {error && <p className="circuit-draft-error" role="alert">{error}</p>}
          {step.decision ? <div className="circuit-run-actions">
            <Button type="submit" value="approve">Valider</Button>
            <Button type="submit" variant="outline" value="return">Retourner pour complément</Button>
          </div> : <Button type="submit">{step.nextId === circuitEnd || run.index + 1 === draft.steps.length ? 'Terminer le test' : 'Étape suivante'}<ArrowRight aria-hidden="true" /></Button>}
        </form> : <section className="circuit-run-card">
          <h2 tabIndex={-1} ref={runHeading}>Test terminé</h2>
          {hasRoutes && <h3 id="circuit-run-results-heading">Parcours suivi</h3>}
          <ol className="circuit-run-results" aria-labelledby={hasRoutes ? 'circuit-run-results-heading' : undefined}>
            {run.trace.map(({index, answer: recordedAnswer, decision}) => {
              const item = draft.steps[index];
              return <li key={item.id}>
                <strong>{item.label.trim()}</strong>
                <span>{item.role.trim()}</span>
                {decision && <p className="circuit-run-decision" data-decision={decision}>{decisionLabels[decision]}</p>}
                {recordedAnswer && <p>{item.question.trim() || (decision === 'return' ? 'Motif du retour' : 'Commentaire')} <span>{recordedAnswer}</span></p>}
              </li>;
            })}
          </ol>
          <Button variant="outline" onClick={startRun}>Recommencer le test</Button>
        </section>}
      </div>
    </main>;
  }

  return <main className="content circuit-draft">
    <div className="circuit-draft-main">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft aria-hidden="true" />Revenir aux modèles</Button>
      <header className="circuit-draft-heading">
        <div>
          <h1>{draft.name.trim() ? 'Brouillon de circuit' : 'Nouveau circuit'}</h1>
          {tabAvailable ? <p>Brouillon conservé dans cet onglet.</p> :
            <p className="circuit-draft-error" role="status">Le stockage de cet onglet est indisponible. Téléchargez le modèle pour le conserver.</p>}
        </div>
        <Button ref={testButton} onClick={startRun}><Play aria-hidden="true" />Tester le circuit</Button>
      </header>
      {issues.length > 0 && <div className="circuit-draft-problems" ref={problemList} tabIndex={-1} role="alert">
        <h2>Vérifiez le circuit</h2>
        <ul>{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
      </div>}
      <label className="circuit-draft-name">
        <span>Nom du circuit</span>
        <input ref={titleField} value={draft.name} onChange={event => save({...draft, name: event.target.value})} maxLength={100} required />
      </label>
      <section aria-labelledby="circuit-draft-steps">
        <h2 id="circuit-draft-steps">Étapes</h2>
        <ol className="circuit-draft-steps">
          {draft.steps.map((step, index) => <li key={step.id} className="circuit-draft-step">
            <div className="circuit-draft-step-top">
              <h3>Étape {index + 1}</h3>
              <div className="circuit-draft-step-actions">
                <Button variant="ghost" size="icon" aria-label={'Monter l’étape ' + (index + 1)} title="Monter" disabled={index === 0}
                  onClick={() => save(reorderCircuitStep(draft, step.id, -1))}><ArrowUp aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={'Descendre l’étape ' + (index + 1)} title="Descendre" disabled={index === draft.steps.length - 1}
                  onClick={() => save(reorderCircuitStep(draft, step.id, 1))}><ArrowDown aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={'Retirer l’étape ' + (index + 1)} title="Retirer"
                  onClick={() => removeStep(step.id)}><Trash2 aria-hidden="true" /></Button>
              </div>
            </div>
            <div className="circuit-draft-step-fields">
              <label><span>Intitulé</span>
                <input id={'circuit-step-label-' + step.id} value={step.label} maxLength={120} required
                  onChange={event => updateStep(step.id, {label: event.target.value})} />
              </label>
              <label><span>Fonction responsable</span>
                <input id={'circuit-step-role-' + step.id} value={step.role} maxLength={100} required
                  onChange={event => updateStep(step.id, {role: event.target.value})} />
              </label>
            </div>
            <details>
              <summary>{step.question.trim() ? 'Question de l’étape' : 'Ajouter une question'}</summary>
              <label><span>Question posée lors du test</span>
                <input value={step.question} maxLength={160} onChange={event => updateStep(step.id, {question: event.target.value})} />
              </label>
              <label className="circuit-draft-check">
                <input type="checkbox" checked={step.required} disabled={!step.question.trim()}
                  onChange={event => updateStep(step.id, {required: event.target.checked})} />
                Réponse obligatoire
              </label>
            </details>
            <div className="circuit-draft-routing">
              {step.decision ? <fieldset>
                <legend><GitBranch aria-hidden="true" />Décision</legend>
                <div className="circuit-draft-step-fields">
                  <label><span id={'circuit-approve-label-' + step.id}>Si validé</span>
                    <select id={'circuit-approve-to-' + step.id} aria-labelledby={'circuit-approve-label-' + step.id}
                      value={step.decision.approveTo} onChange={event => updateStep(step.id, {
                      decision: {...step.decision!, approveTo: event.target.value},
                    })}>{destinations(draft, index, step.decision.approveTo)}</select>
                  </label>
                  <label><span id={'circuit-return-label-' + step.id}>Si retourné</span>
                    <select aria-labelledby={'circuit-return-label-' + step.id} value={step.decision.returnTo} onChange={event => updateStep(step.id, {
                      decision: {...step.decision!, returnTo: event.target.value},
                    })}>{destinations(draft, index, step.decision.returnTo)}</select>
                  </label>
                </div>
                <Button type="button" size="sm" variant="ghost" onClick={() => setDecision(step, index, false)}>Retirer la décision</Button>
              </fieldset> : <>
                <label><span id={'circuit-following-label-' + step.id}>Suite de l’étape</span>
                  <select aria-labelledby={'circuit-following-label-' + step.id} value={step.nextId ?? ''}
                    onChange={event => updateStep(step.id, {nextId: event.target.value || undefined})}>
                    <option value="">{index + 1 === draft.steps.length ? 'Fin du circuit par défaut' : 'Étape suivante'}</option>
                    {destinations(draft, index, step.nextId ?? '')}
                  </select>
                </label>
                <Button id={'circuit-add-decision-' + step.id} type="button" size="sm" variant="ghost"
                  onClick={() => setDecision(step, index, true)}><GitBranch aria-hidden="true" />Ajouter une décision</Button>
              </>}
            </div>
          </li>)}
        </ol>
        <Button ref={addStepButton} variant="outline" disabled={draft.steps.length >= circuitStepLimit}
          onClick={addStep}><Plus aria-hidden="true" />Ajouter une étape</Button>
      </section>
      <footer className="circuit-draft-footer">
        <Button variant="outline" onClick={downloadBpmn}><Download aria-hidden="true" />Télécharger le modèle BPMN</Button>
        {(draft.name.trim() || draft.steps.length > 0) && !confirmReset && <Button variant="ghost" onClick={() => setConfirmReset(true)}>Effacer le brouillon</Button>}
        {confirmReset && <div className="circuit-draft-reset">
          <p>Effacer le brouillon et ses étapes ?</p>
          <Button variant="outline" size="sm" onClick={() => setConfirmReset(false)}>Annuler</Button>
          <Button variant="destructive" size="sm" onClick={() => {save(emptyCircuit()); setShowIssues(false); titleField.current?.focus();}}>Effacer</Button>
        </div>}
      </footer>
    </div>
  </main>;
}
