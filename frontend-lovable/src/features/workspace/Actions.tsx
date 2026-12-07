import {useEffect,useId,useMemo,useRef,useState,type FormEvent} from 'react';
import {Plus,List,Columns3,Search,MessageSquare,RefreshCw,ChartGantt} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {statuses,formatDate} from './model';
import {SourcePreview} from './SourcePreview';
import {loadNativeActions,changeNativeAction,createNativeAction,flushNativeActions,type NativeAction} from './native-actions';
import {preservePanels,registerPreserver} from './panel-lifecycle';
import {isPlanningTrial,planningTrialEvent,readPlanningActions} from './planning-persistence';
import {useActionParticipantNames} from './use-action-participant-names';
import {parseCivilDayInput} from './planning-model.mjs';
import './project-tracking.css';

const readActionId=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('action');

export function Actions({projectId,canEditProject=true,showPlanning=false}:{projectId?:string;canEditProject?:boolean;showPlanning?:boolean}){
 const {state,api,bootstrap,refresh,session,activeCommissionId}=useWorkspace();const canWrite=canEditProject&&session?.public_demo!==true&&bootstrap?.permissions?.workspace?.write===true;
 const trial=isPlanningTrial(session,activeCommissionId);
 const ids=useMemo(()=>projectId?[projectId]:state.projects.map(project=>project.id),[projectId,state.projects.map(project=>project.id).join('|')]);
 const [items,setItems]=useState<NativeAction[]>(()=>readPlanningActions(ids,trial)),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [view,setView]=useState(()=>new URLSearchParams(location.hash.split('?')[1]||'').get('view')==='kanban'?'kanban':'table'),[search,setSearch]=useState(''),[status,setStatus]=useState('Tous les statuts'),[owner,setOwner]=useState('Tous les responsables'),[priority,setPriority]=useState('Toutes les priorités'),[projectFilter,setProjectFilter]=useState('');
 const [selected,setSelected]=useState<NativeAction|null>(null),[create,setCreate]=useState(false),[edit,setEdit]=useState<Record<string,string>>({});
 const [source,setSource]=useState<{id:string;focus:HTMLElement}|null>(null);
 const [requestedAction,setRequestedAction]=useState(readActionId);
 const [createProjectId,setCreateProjectId]=useState<string>(''),[createOwner,setCreateOwner]=useState<string>('');
 const [createDateError,setCreateDateError]=useState<{field:'start'|'due';message:string}|null>(null);
 const createDateHint=useId(),createDateAlert=useId();
 const createOwners=useActionParticipantNames(api,createProjectId,create&&canWrite);
 const editParticipants=useActionParticipantNames(api,selected?.projectId||'',Boolean(selected)&&canWrite);
 const [filtersOpen,setFiltersOpen]=useState(()=>!window.matchMedia('(max-width:640px)').matches);
 useEffect(()=>{const media=window.matchMedia('(max-width:640px)');const changed=()=>setFiltersOpen(!media.matches);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed);},[]);
 const alive=useRef(true),pending=useRef(false),opener=useRef<HTMLElement|null>(null);
 const refreshRows=()=>{if(alive.current)setItems(readPlanningActions(ids,trial));};
 const load=async()=>{setLoading(true);setError('');try{await loadNativeActions(api,ids,canWrite);refreshRows();}catch(failure){if(alive.current)setError(failure instanceof Error?failure.message:'Le suivi ne peut pas être chargé. Réessayez.');}finally{if(alive.current)setLoading(false);}};
 useEffect(()=>{
  alive.current=true;
  refreshRows();
  void load();
  window.addEventListener('travaux:native-actions',refreshRows);
  window.addEventListener(planningTrialEvent,refreshRows);
  const unregister=registerPreserver(flushNativeActions,()=>pending.current);
  return()=>{
   alive.current=false;
   window.removeEventListener('travaux:native-actions',refreshRows);
   window.removeEventListener(planningTrialEvent,refreshRows);
   unregister();
  };
 },[api,ids.join('|'),canWrite,trial]);
 useEffect(()=>{const changed=async(event:Event)=>{if(!(event instanceof CustomEvent)||event.detail?.operation!=='action'||!ids.includes(event.detail?.projectId))return;try{await preservePanels();await load();}catch(failure){if(alive.current)setError(failure instanceof Error?failure.message:'Les actions ont changé. Rechargez la liste.');}};window.addEventListener('travaux:assistant-change',changed);return()=>window.removeEventListener('travaux:assistant-change',changed);},[api,ids.join('|'),canWrite,trial]);
 const visibleItems=items.filter(action=>ids.includes(action.projectId));
 const actions=visibleItems.filter(action=>(!projectFilter||action.projectId===projectFilter)&&`${action.title} ${action.description}`.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))&&(status==='Tous les statuts'||action.status===status)&&(owner==='Tous les responsables'||action.owner===owner)&&(priority==='Toutes les priorités'||action.priority===priority));
 const owners=[...new Set([...visibleItems.map(action=>action.owner),...state.projects.map(project=>project.owner)].filter(Boolean))];
 const editOwners=[...new Set([...editParticipants,edit.owner,selected?.owner].filter(Boolean))];
 const priorities=[...new Set(['Haute','Normale','Basse',...visibleItems.map(action=>action.priority).filter(Boolean)])];
 const states=[...new Set([...statuses,...visibleItems.map(action=>action.status).filter(Boolean)])];
 const chooseView=(value:string)=>{setView(value);const [path,query='']=location.hash.split('?');const params=new URLSearchParams(query);params.set('view',value);history.replaceState(null,'',`${path}?${params}`);};
 async function change(action:NativeAction,patch:Record<string,string>){if(!canWrite||pending.current||!ids.includes(action.projectId))return false;pending.current=true;setBusy(true);setError('');try{await changeNativeAction(api,action,patch);refreshRows();return true;}catch(failure){setError(failure instanceof Error?failure.message:'La modification n’a pas pu être enregistrée.');return false;}finally{pending.current=false;if(alive.current)setBusy(false);}}
 async function createAction(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(pending.current)return;
  if(!ids.includes(createProjectId)){setError('Choisissez un chantier autorisé.');return;}
  const form=event.currentTarget,data=new FormData(form);
  const startDate=parseCivilDayInput(String(data.get('start')||''));
  const dueDate=parseCivilDayInput(String(data.get('due')||''));
  function invalidDate(field:'start'|'due',message:string){
   setCreateDateError({field,message});
   form.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
  }
  if(startDate===null)return invalidDate('start','Saisissez une date de début valide au format JJ/MM/AAAA.');
  if(dueDate===null)return invalidDate('due','Saisissez une échéance valide au format JJ/MM/AAAA.');
  if(startDate&&dueDate&&startDate>dueDate)return invalidDate('due','L’échéance doit être le même jour ou après le début.');
  pending.current=true;setBusy(true);setError('');
  try{
   await createNativeAction(api,createProjectId,{title:String(data.get('title')),description:String(data.get('description')||''),owner:createOwner.trim(),startDate,dueDate,priority:String(data.get('priority')||'Normale'),status:'À faire'});
   refreshRows();setCreate(false);void refresh();
  }catch(failure){setError(failure instanceof Error?failure.message:'L’action n’a pas pu être créée.');}
  finally{pending.current=false;setBusy(false);}
 }
 const open=(action:NativeAction,trigger:HTMLElement|null=null)=>{opener.current=trigger;setSelected(action);setEdit({title:action.title,description:action.description,status:action.status||'À faire',owner:action.owner,startDate:action.start||'',dueDate:action.due,priority:action.priority||'Normale'});};
 useEffect(()=>{const update=()=>setRequestedAction(readActionId());window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update);},[]);
 useEffect(()=>{
  if(!requestedAction||selected?.id===requestedAction)return;
  const target=items.find(action=>ids.includes(action.projectId)&&action.id===requestedAction);
  if(target)open(target);
 },[requestedAction,selected?.id,items,ids]);
 const closeAction=()=>{
  setSelected(null);setRequestedAction(null);setSource(null);
  const [path,query='']=location.hash.split('?');const params=new URLSearchParams(query);
  if(params.has('action')){params.delete('action');history.replaceState(null,'',`${path}${params.size?'?'+params:''}`);}
 };
 const actionLabel=`${visibleItems.length} ${visibleItems.length===1?'action':'actions'}`;
 const showCount=actions.length!==visibleItems.length;
 const selectedTitle=state.projects.find(project=>project.id===selected?.projectId)?.title;
 const linkedSource=selected?.source;
 const sourceButton=linkedSource&&<Button type="button" variant="link" className="source-link" disabled={busy} onClick={event=>setSource({id:linkedSource,focus:event.currentTarget})}><MessageSquare size={15}/>Message lié</Button>;
 const activeSource=source&&selected&&ids.includes(selected.projectId)&&source.id===linkedSource?source:null;
 const dateText=(value?:string)=>formatDate(value,'—',true);
 const dateHref=(action:NativeAction)=>`#/chantiers/${encodeURIComponent(action.projectId)}?${new URLSearchParams({view:'gantt',date:action.start||action.due,action:action.id})}`;
 const control=(key:string,value:string)=>setEdit(previous=>({...previous,[key]:value}));
 return <section className={projectId?'actions-section':'content actions-page'} aria-label="Suivi des actions">
 {!projectId&&<div className="page-heading"><div><h1>Actions</h1></div></div>}
 <div className="action-list-heading">
  <h2>{actionLabel}</h2>
  {canWrite&&ids.length>0&&<Button onClick={()=>{setCreateProjectId(projectId||'');setCreateOwner('');setCreateDateError(null);setError('');setCreate(true);}} size="sm"><Plus/>Créer une action</Button>}
 </div>
 <div className="filterbar wrap action-list-tools">
  <div className="search-field"><Search size={16}/><input aria-label="Rechercher une action" placeholder="Rechercher une action…" value={search} onChange={event=>setSearch(event.target.value)}/></div>
  <select value={status} onChange={event=>setStatus(event.target.value)} aria-label="Statut des actions">{['Tous les statuts',...states].map(value=><option key={value}>{value}</option>)}</select>
  <details className="actions-secondary-filters" open={filtersOpen}>
   <summary aria-expanded={filtersOpen} onClick={event=>{event.preventDefault();setFiltersOpen(value=>!value);}}>Filtres{[owner!=='Tous les responsables',priority!=='Toutes les priorités',Boolean(projectFilter)].filter(Boolean).length?` (${[owner!=='Tous les responsables',priority!=='Toutes les priorités',Boolean(projectFilter)].filter(Boolean).length})`:''}</summary>
   <div><select value={owner} onChange={event=>setOwner(event.target.value)} aria-label="Responsable">{['Tous les responsables',...owners].map(value=><option key={value}>{value}</option>)}</select><select value={priority} onChange={event=>setPriority(event.target.value)} aria-label="Priorité">{['Toutes les priorités',...priorities].map(value=><option key={value}>{value}</option>)}</select>{!projectId&&<select aria-label="Chantier des actions" value={projectFilter} onChange={event=>setProjectFilter(event.target.value)}><option value="">Tous les chantiers</option>{state.projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select>}</div>
  </details>
  <Button variant="ghost" size="icon" aria-label="Actualiser les actions" onClick={()=>void load()} disabled={loading||busy}><RefreshCw size={15}/></Button>
  {showCount&&<p role="status" className="action-filter-count">{actions.length} sur {visibleItems.length}</p>}
  <div className="action-list-switch" role="group" aria-label="Vue des actions"><Button variant={view==='table'?'secondary':'ghost'} size="sm" aria-pressed={view==='table'} onClick={()=>chooseView('table')}><List/>Tableau</Button><Button variant={view==='kanban'?'secondary':'ghost'} size="sm" aria-pressed={view==='kanban'} onClick={()=>chooseView('kanban')}><Columns3/>Kanban</Button></div>
 </div>
 {loading&&<p className="actions-loading" role="status">Chargement du suivi enregistré…</p>}{error&&<div className="form-error" role="alert">{error} <Button variant="link" onClick={()=>void load()}>Actualiser</Button></div>}
 {view==='kanban'?<div className="kanban">{states.map(stateName=><div className="kanban-column" key={stateName} onDragOver={event=>{if(canWrite)event.preventDefault();}} onDrop={event=>{event.preventDefault();const action=visibleItems.find(item=>item.id===event.dataTransfer.getData('text/plain'));if(canWrite&&action)void change(action,{status:stateName});}}><h3><span className={stateName==='Terminé'?'project-dot green':'project-dot amber'}/>{stateName}<span>{actions.filter(action=>(action.status||'À faire')===stateName).length}</span></h3>{actions.filter(action=>(action.status||'À faire')===stateName).map(action=><div className="action-card" draggable={canWrite&&!busy} onDragStart={event=>event.dataTransfer.setData('text/plain',action.id)} key={action.id} data-row-id={action.id}><Button variant="ghost" className="card-title" onClick={()=>open(action)}>{action.title}</Button>{!projectId&&<small>{state.projects.find(project=>project.id===action.projectId)?.title}</small>}<div><span className={action.priority==='Haute'?'priority high':'priority'}>{action.priority||'Normale'}</span><span>{formatDate(action.due,'À planifier')}</span></div>{canWrite&&<select aria-label={'Statut de '+action.title} value={action.status||'À faire'} disabled={busy} onChange={event=>void change(action,{status:event.target.value})}>{states.map(value=><option key={value}>{value}</option>)}</select>}</div>)}</div>)}</div>:actions.length>0&&<div className="action-table-scroll" role="region" aria-label="Tableau des actions" tabIndex={0}>
  <table className="action-data-table">
   <thead><tr><th scope="col">Action</th><th scope="col">Statut</th><th scope="col">Responsable</th><th scope="col">Début</th><th scope="col">Échéance</th><th scope="col">Priorité</th></tr></thead>
   <tbody>{actions.map(action=><tr key={action.id} data-row-id={action.id}>
    <th scope="row">
     <button type="button" className="action-row-title" onClick={event=>open(action,event.currentTarget)}>{action.title}</button>
     {!projectId&&<small>{state.projects.find(project=>project.id===action.projectId)?.title}</small>}
     {showPlanning&&action.due&&<a className="action-row-planning" href={dateHref(action)}><ChartGantt size={14} aria-hidden="true"/>Voir sur le planning<span className="sr-only"> · {action.title}</span></a>}
    </th>
    <td>{canWrite?<select aria-label={'Statut de '+action.title} value={action.status||'À faire'} disabled={busy} onChange={event=>void change(action,{status:event.target.value})}>{states.map(value=><option key={value}>{value}</option>)}</select>:<span className="action-row-status">{action.status||'Statut non renseigné'}</span>}</td>
    <td>{action.owner||'À attribuer'}</td>
    <td>{action.start?<time dateTime={action.start}>{dateText(action.start)}</time>:'—'}</td>
    <td>{action.due?<time dateTime={action.due}>{dateText(action.due)}</time>:'—'}</td>
    <td><span className={action.priority==='Haute'?'priority high':'priority'}>{action.priority||'Normale'}</span></td>
   </tr>)}</tbody>
  </table>
 </div>}
 {!loading&&!actions.length&&!error&&<div className="empty">Aucune action pour cette sélection.</div>}
 <Dialog open={Boolean(selected&&ids.includes(selected.projectId))} onOpenChange={open=>{if(!open&&!busy)closeAction();}}>
  <DialogContent onCloseAutoFocus={event=>{if(opener.current?.isConnected){event.preventDefault();opener.current.focus();}}}>
   <DialogTitle>{selected?.title}</DialogTitle>
   <DialogDescription>{selectedTitle}</DialogDescription>
   {selected&&canWrite&&<form className="form-stack" onSubmit={async event=>{
    event.preventDefault();
    if(edit.startDate&&edit.dueDate&&edit.startDate>edit.dueDate){setError('L’échéance doit être le même jour que le début ou après.');return;}
    if(await change(selected,edit))closeAction();
   }}>
    <label>Intitulé<input value={edit.title||''} required maxLength={500} onChange={event=>control('title',event.target.value)}/></label>
    <label>Description<textarea value={edit.description||''} maxLength={4000} onChange={event=>control('description',event.target.value)}/></label>
    <label>Statut<select value={edit.status} onChange={event=>control('status',event.target.value)}>{states.map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Responsable de suivi<input list="edit-action-owners" value={edit.owner||''} maxLength={200} onChange={event=>control('owner',event.target.value)}/></label>
    <div className="form-pair"><label>Début<input type="date" value={edit.startDate||''} onChange={event=>control('startDate',event.target.value)}/></label><label>Échéance<input type="date" value={edit.dueDate||''} onChange={event=>control('dueDate',event.target.value)}/></label></div>
    <label>Priorité<select value={edit.priority} onChange={event=>control('priority',event.target.value)}>{priorities.map(value=><option key={value}>{value}</option>)}</select></label>
    {sourceButton}
    {error&&<p className="form-error" role="alert">{error}</p>}
    <Button type="submit" disabled={busy}>{busy?'Enregistrement…':'Enregistrer les modifications'}</Button>
   </form>}
   {selected&&!canWrite&&<>
    {selected.description&&<p className="action-dialog-description">{selected.description}</p>}
    <dl className="action-dialog-facts">
     <div><dt>Statut</dt><dd>{selected.status||'Non renseigné'}</dd></div>
     <div><dt>Responsable de suivi</dt><dd>{selected.owner||'À attribuer'}</dd></div>
     <div><dt>Début</dt><dd>{dateText(selected.start)}</dd></div>
     <div><dt>Échéance</dt><dd>{dateText(selected.due)}</dd></div>
     <div><dt>Priorité</dt><dd>{selected.priority||'Normale'}</dd></div>
    </dl>
    {sourceButton}
    {showPlanning&&selected.due&&<a className="action-row-planning" href={dateHref(selected)}><ChartGantt size={14} aria-hidden="true"/>Voir sur le planning</a>}
   </>}
  </DialogContent>
 </Dialog>
 <SourcePreview api={api} sourceId={activeSource?.id??null} returnFocus={activeSource?.focus??null} onClose={()=>setSource(null)}/>
 <Dialog open={create} onOpenChange={open=>{if(!busy)setCreate(open);}}>
  <DialogContent>
   <DialogTitle>Créer une action</DialogTitle>
   <DialogDescription>Une même action dans toutes les vues.</DialogDescription>
   <form className="form-stack action-create-form" onSubmit={createAction}>
    <label>Titre<input name="title" required maxLength={500}/></label>
    <label>Chantier<select name="project" required value={createProjectId} disabled={Boolean(projectId)} onChange={e=>{setCreateProjectId(e.target.value);setCreateOwner('');}}>{!projectId&&<option value="" disabled>Choisir un chantier…</option>}{state.projects.filter(project=>!projectId||project.id===projectId).map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
    <label>Responsable de suivi<input name="owner" list="create-action-owners" value={createOwner} maxLength={200} placeholder="Participant, service ou contact externe" disabled={!createProjectId} onChange={e=>setCreateOwner(e.target.value)}/></label>
    <div>
     <div className="grid grid-cols-2 gap-3">
      {([['start','Début'],['due','Échéance']] as const).map(([field,label])=>{
       const invalid=createDateError?.field===field;
       return <label key={field}>{label}<input type="text" name={field} inputMode="numeric" placeholder="jj/mm/aaaa" maxLength={12}
        aria-invalid={invalid||undefined} aria-describedby={invalid?`${createDateHint} ${createDateAlert}`:createDateHint}
        onChange={()=>setCreateDateError(null)}/></label>;
      })}
     </div>
     <p id={createDateHint} className="mt-1 text-xs text-muted-foreground">Dates facultatives, au format JJ/MM/AAAA.</p>
     {createDateError&&<p id={createDateAlert} className="form-error" role="alert">{createDateError.message}</p>}
    </div>
    <label>Priorité<select name="priority"><option>Normale</option><option>Haute</option><option>Basse</option></select></label>
    <label>Description<textarea name="description" maxLength={4000}/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <Button type="submit" disabled={busy}><Plus/>{busy?'Création…':'Créer l’action'}</Button>
   </form>
  </DialogContent>
 </Dialog>
 <datalist id="create-action-owners">{createOwners.map(value=><option key={value} value={value}/>)}</datalist>
 <datalist id="edit-action-owners">{editOwners.map(value=><option key={value} value={value}/>)}</datalist>
 <datalist id="action-owners">{owners.map(value=><option key={value} value={value}/>)}</datalist>
 </section>;
}
