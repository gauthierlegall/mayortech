import {useEffect, useRef, useState, type FormEvent} from 'react';
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, Play, Plus, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  advanceCircuit, buildCircuitBpmn, circuitDraftComplete, circuitStepLimit, emptyCircuit, readCircuitDraft,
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

type CircuitRun = {index: number; answers: string[]};

export function CircuitDraftEditor({onBack}: {onBack: () => void}) {
  const [draft, setDraft] = useState(tabDraft);
  const [tabAvailable, setTabAvailable] = useState(true);
  const [run, setRun] = useState<CircuitRun | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const runHeading = useRef<HTMLHeadingElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const addStepButton = useRef<HTMLButtonElement>(null);
  const testButton = useRef<HTMLButtonElement>(null);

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

  function completeDraft() {
    if (circuitDraftComplete(draft)) return true;
    setError('Renseignez le nom du circuit et la fonction responsable de chaque étape.');
    if (!draft.name.trim()) titleField.current?.focus();
    else if (!draft.steps.length) addStepButton.current?.focus();
    else {
      const incomplete = draft.steps.find(step => !step.label.trim() || !step.role.trim());
      if (incomplete) document.getElementById((incomplete.label.trim() ? 'circuit-step-role-' : 'circuit-step-label-') + incomplete.id)?.focus();
    }
    return false;
  }

  function startRun() {
    if (!completeDraft()) return;
    setError('');
    setAnswer('');
    setRun({index: 0, answers: []});
  }

  function submitStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!run) return;
    const result = advanceCircuit(draft, run.index, answer);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setAnswer('');
    setRun({index: result.next, answers: [...run.answers, result.answer]});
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
    return <main className="content circuit-draft">
      <div className="circuit-draft-main circuit-draft-run">
        <Button variant="ghost" size="sm" onClick={returnToDraft}><ArrowLeft aria-hidden="true" />Retour au brouillon</Button>
        <h1>{draft.name.trim()}</h1>
        {step ? <form onSubmit={submitStep} className="circuit-run-card">
          <p className="circuit-draft-meta">Étape {run.index + 1} sur {draft.steps.length}</p>
          <h2 tabIndex={-1} ref={runHeading}>{step.label.trim()}</h2>
          <p>Pris en charge par {step.role.trim()}</p>
          {step.question.trim() && <label>
            <span>{step.question.trim()}{step.required && <small>Champ obligatoire</small>}</span>
            <textarea value={answer} onChange={event => setAnswer(event.target.value)} rows={3} maxLength={1000} required={step.required} />
          </label>}
          {error && <p className="circuit-draft-error" role="alert">{error}</p>}
          <Button type="submit">{run.index + 1 === draft.steps.length ? 'Terminer le test' : 'Étape suivante'}<ArrowRight aria-hidden="true" /></Button>
        </form> : <section className="circuit-run-card">
          <h2 tabIndex={-1} ref={runHeading}>Test terminé</h2>
          <ol className="circuit-run-results">
            {draft.steps.map((item, index) => <li key={item.id}>
              <strong>{item.label.trim()}</strong>
              <span>{item.role.trim()}</span>
              {run.answers[index] && <p>{item.question.trim()} <span>{run.answers[index]}</span></p>}
            </li>)}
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
      {error && <p className="circuit-draft-error" role="alert">{error}</p>}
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
          <Button variant="destructive" size="sm" onClick={() => {save(emptyCircuit()); titleField.current?.focus();}}>Effacer</Button>
        </div>}
      </footer>
    </div>
  </main>;
}
