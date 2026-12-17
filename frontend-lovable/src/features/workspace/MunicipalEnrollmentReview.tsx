import {useId, useState, type CSSProperties, type FormEvent} from 'react';
import {Check, FileText, GitBranch, Globe2, KeyRound, LayoutGrid, Network, Workflow} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  enrollmentReadiness, orderStructure, prepareCorrection, publicSourceHref,
  type EnrollmentDecision, type EnrollmentGroup, type EnrollmentItem, type EnrollmentItemCorrection, type EnrollmentSource, type EnrollmentState,
} from './municipal-enrollment-model';

const groups = [
  {id:'structure', label:'Organigramme', icon:Network, empty:'L’organigramme apparaîtra à partir de vos réponses et des pièces jointes.'},
  {id:'modules', label:'Modules', icon:LayoutGrid, empty:'Les outils proposés pour vos services apparaîtront ici.'},
  {id:'workflows', label:'Circuits', icon:Workflow, empty:'Les étapes et fonctions proposées pour vos circuits apparaîtront ici.'},
  {id:'access', label:'Accès', icon:KeyRound, empty:'Les périmètres et actions proposés par profil apparaîtront ici.'},
] as const;
const decisions = {
  pending:'À vérifier', confirmed:'Confirmé', deferred:'À revoir', excluded:'Écarté',
} as const;
const sourceKinds = {web:'Source publique', document:'Pièce jointe', answer:'Entretien'} as const;
type ReviewItem = (id:string, decision:EnrollmentDecision, fields?:Partial<EnrollmentItemCorrection>) => Promise<boolean>;

function parentOptions(item:EnrollmentItem, structures:EnrollmentItem[]) {
  const structureIndex = new Map(structures.map(structure => [structure.id, structure]));
  return structures.filter(candidate => {
    const visited = new Set([item.id]);
    let node:EnrollmentItem | undefined = candidate;
    while (node) {
      if (visited.has(node.id)) return false;
      visited.add(node.id);
      node = node.parent_id ? structureIndex.get(node.parent_id) : undefined;
    }
    return true;
  });
}

export function EnrollmentEvidence({sources}:{sources:EnrollmentSource[]}) {
  return <ul className="muni-enroll__evidence">
    {sources.map(source => {
      const Icon = source.kind === 'web' ? Globe2 : FileText;
      const href = source.kind === 'web' ? publicSourceHref(source.url) : null;
      return <li key={source.id}>
        <Icon size={16} aria-hidden="true"/>
        <div>
          {href ? <a href={href} target="_blank" rel="noreferrer">{source.title}</a> : <strong>{source.title}</strong>}
          <div className="muni-enroll__source-meta">{sourceKinds[source.kind]}{source.locator && ` · ${source.locator}`}</div>
          {source.excerpt && <blockquote>{source.excerpt}</blockquote>}
        </div>
      </li>;
    })}
  </ul>;
}

function EnrollmentReviewRow({item, depth, parent, structures, sources, locked, busy, onReview}:{
  item:EnrollmentItem; depth:number; parent?:EnrollmentItem; sources:EnrollmentSource[];
  structures:EnrollmentItem[]; locked:boolean; busy:boolean; onReview:ReviewItem;
}) {
  const heading = useId();
  const [edit, setEdit] = useState<{original:EnrollmentItemCorrection; values:EnrollmentItemCorrection} | null>(null);
  const [showSources, setShowSources] = useState(false);
  const correction = edit && prepareCorrection(edit.original, edit.values, item);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correction || busy || locked) return;
    const updated = await onReview(item.id, 'confirmed', correction);
    if (updated) setEdit(null);
  }
  return <article className="muni-enroll__review-row" aria-labelledby={heading}
    style={{'--enrollment-depth':Math.min(depth, 3)} as CSSProperties}>
    <header>
      <div>
        <h4 id={heading}>{item.label}</h4>
        {parent && <span className="muni-enroll__parent"><GitBranch size={13} aria-hidden="true"/>Rattaché à {parent.label}</span>}
      </div>
      <span className="muni-enroll__decision" data-decision={item.decision}>{decisions[item.decision]}</span>
    </header>
    {edit && !locked ? <form className="muni-enroll__correction" onSubmit={event => void save(event)}>
      <label>Intitulé <input autoFocus aria-label="Intitulé" required maxLength={140} value={edit.values.label}
        onChange={event => setEdit({...edit, values:{...edit.values, label:event.target.value}})}/></label>
      <label>Précisions <textarea aria-label="Précisions" required maxLength={1000} rows={3} value={edit.values.detail}
        onChange={event => setEdit({...edit, values:{...edit.values, detail:event.target.value}})}/></label>
      {item.parent_id && <label>Rattachement <select value={edit.values.parent_id ?? item.parent_id}
        onChange={event => setEdit({...edit, values:{...edit.values, parent_id:event.target.value}})}>
        {parentOptions(item, structures).map(option => <option value={option.id} key={option.id}>{option.label}</option>)}
      </select></label>}
      {correction === null && <p role="alert">Un champ modifié a changé dans un autre onglet. Annulez puis ouvrez la correction pour relire la version actuelle.</p>}
      <div className="muni-enroll__review-actions">
        <Button type="submit" size="sm" disabled={busy || !correction || !edit.values.label.trim() || !edit.values.detail.trim()}>Confirmer la correction</Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setEdit(null)}>Annuler</Button>
      </div>
    </form> : <>
      {item.detail && <p>{item.detail}</p>}
      {item.new_evidence && <p>De nouvelles sources éclairent cette proposition. Relisez-la avant de confirmer.</p>}
      {sources.length > 0 && <div className="muni-enroll__source-toggle">
        <button type="button" aria-expanded={showSources} onClick={() => setShowSources(!showSources)}>
          <FileText size={14} aria-hidden="true"/>{sources.length === 1 ? 'Voir la source' : `Voir les ${sources.length} sources`}
        </button>
        {showSources && <EnrollmentEvidence sources={sources}/>}
      </div>}
      {!locked && <div className="muni-enroll__review-actions" role="group" aria-label={`Décisions pour ${item.label}`}>
        {item.decision !== 'confirmed' && <Button size="sm" variant="outline" disabled={busy} onClick={() => void onReview(item.id, 'confirmed')}><Check size={14} aria-hidden="true"/>Confirmer</Button>}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
          const current = {label:item.label, detail:item.detail, parent_id:item.parent_id};
          setEdit({original:current, values:current});
        }}>Corriger</Button>
        {item.decision !== 'deferred' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onReview(item.id, 'deferred')}>Revoir plus tard</Button>}
        {item.decision !== 'excluded' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onReview(item.id, 'excluded')}>Écarter</Button>}
      </div>}
    </>}
  </article>;
}

export function MunicipalEnrollmentReview({state, busy, researching, onReview, onPublish, onReopen}:{
  state:EnrollmentState; busy:boolean; researching:boolean; onReview:ReviewItem; onPublish:() => void; onReopen?:() => void;
}) {
  const [active, setActive] = useState<EnrollmentGroup>('structure');
  const locked = state.stage === 'published';
  const items = locked ? state.published_items ?? state.items.filter(item => item.decision === 'confirmed') : state.items;
  const group = groups.find(entry => entry.id === active) ?? groups[0];
  const activeItems = items.filter(item => item.group === active);
  const rows = active === 'structure' ? orderStructure(activeItems) : activeItems.map(item => ({item, depth:0}));
  const sourceIndex = new Map(state.sources.map(source => [source.id, source]));
  const itemIndex = new Map(items.map(item => [item.id, item]));
  const structures = items.filter(item => item.group === 'structure');
  const status = enrollmentReadiness(items);
  const GroupIcon = group.icon;

  return <aside className="muni-enroll__panel muni-enroll__review" aria-label="Revue de la configuration">
    <header className="muni-enroll__panel-head">
      <h3>{locked ? 'Configuration publiée' : 'Aperçu de la configuration'}</h3>
      {items.length > 0 && !locked && <p aria-live="polite">{status.pending ? `${status.pending} à vérifier` : `${status.confirmed} confirmé${status.confirmed > 1 ? 's' : ''}`}</p>}
    </header>
    <nav className="muni-enroll__groups" aria-label="Éléments à vérifier">
      {groups.map(entry => {
        const Icon = entry.icon;
        return <button key={entry.id} type="button" aria-pressed={active === entry.id} onClick={() => setActive(entry.id)}>
          <Icon size={16} aria-hidden="true"/>{entry.label}
        </button>;
      })}
    </nav>
    <div className="muni-enroll__review-body">
      {rows.length ? rows.map(({item, depth}) => <EnrollmentReviewRow key={item.id} item={item} depth={depth}
        parent={item.parent_id ? itemIndex.get(item.parent_id) : undefined}
        structures={structures}
        sources={item.source_ids.flatMap(id => sourceIndex.get(id) ?? [])}
        locked={locked} busy={busy} onReview={onReview}/>) : <div className="muni-enroll__empty">
        <GroupIcon size={24} aria-hidden="true"/>
        <p>{locked ? 'Aucun élément de cette rubrique n’a été publié.' : group.empty}</p>
      </div>}
      {state.sources.length > 0 && <details className="muni-enroll__all-sources">
        <summary>Sources de l’entretien ({state.sources.length})</summary>
        <EnrollmentEvidence sources={state.sources}/>
      </details>}
    </div>
    {locked && <div className="muni-enroll__publish">
      <Button asChild size="sm" variant="outline"><a href="#/organigramme">Voir l’organigramme</a></Button>
      {onReopen && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onReopen}>Modifier la configuration</Button>}
    </div>}
    {state.stage === 'review' && <div className="muni-enroll__publish">
      {!status.canPublish && <p>{status.pending ? 'Décidez pour chaque proposition avant de publier.' : 'Confirmez une structure et les éléments liés aux propositions retenues.'}</p>}
      {status.canPublish && researching && <p>Attendez la fin de la recherche pour publier.</p>}
      <Button type="button" disabled={busy || researching || !status.canPublish} onClick={onPublish}>Publier la configuration</Button>
    </div>}
  </aside>;
}
