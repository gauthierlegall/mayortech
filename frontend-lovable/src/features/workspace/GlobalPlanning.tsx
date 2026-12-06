import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useLocation} from '@tanstack/react-router';
import {CalendarDays,ChartGantt,ClipboardList,List,RefreshCw,RotateCcw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {formatDate} from './model';
import {flushNativeActions,loadNativeActions,type NativeAction} from './native-actions';
import {registerPreserver} from './panel-lifecycle';
import {initialPlanningMonth,initialPlanningView,loadPlanningProjects,planningMilestones,scheduleOf,scheduleFormPatch,validDay} from './planning-model.mjs';
import {projectOf,type ProjectRecord} from './ProjectPanels.types';
import {PlanningTimeline} from './PlanningTimeline';
import {PlanningActionDialog} from './PlanningActionDialog';
import {SourcePreview} from './SourcePreview';
import {canTrialPlanProject,hasPlanningTrialChanges,isPlanningTrial,planningTrialEvent,readPlanningActions,resetPlanningTrial,savePlanningAction} from './planning-persistence';
import {municipalScenarioDay} from './workspace-presentation.mjs';
import './planning.css';
import './global-planning.css';

const planningReadDeadline=10_000;

export function GlobalPlanning(){
 const {state,api,bootstrap,refresh,session,activeCommissionId}=useWorkspace();
 const canWrite=session?.public_demo!==true&&bootstrap?.permissions?.workspace?.write===true;
 const trial=isPlanningTrial(session,activeCommissionId);
 const ids=useMemo(()=>state.projects.map(project=>project.id),[state.projects.map(project=>project.id).join('|')]);
 const [projects,setProjects]=useState<ProjectRecord[]>([]),[items,setItems]=useState<NativeAction[]>(()=>readPlanningActions(ids,trial)),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [saveStatus,setSaveStatus]=useState<{message:string;error?:boolean}|null>(null);
 const route=useLocation().href;
 const requestedDay=new URLSearchParams(route.split('?')[1]||'').get('date');
 const view=initialPlanningView(route,typeof matchMedia!=='undefined'&&matchMedia('(max-width:640px)').matches);
 const [chosenMonth,setMonth]=useState<string>(),[filter,setFilter]=useState('');
 useEffect(()=>setMonth(undefined),[requestedDay]);
 const chooseView=(next:'gantt'|'list')=>{
  const [path,query='']=location.hash.split('?');
  const params=new URLSearchParams(query);
  params.set('view',next);
  history.replaceState(history.state,'',`${path}?${params}`);
 };
 const [selected,setSelected]=useState<NativeAction|null>(null),[start,setStart]=useState(''),[end,setEnd]=useState(''),[progress,setProgress]=useState(''),[owner,setOwner]=useState(''),[status,setStatus]=useState(''),[formError,setFormError]=useState(''),[source,setSource]=useState<{id:string;focus:HTMLElement|null}|null>(null);
 const [dialogOpen,setDialogOpen]=useState(false);
 const alive=useRef(true),pending=useRef(false),loadEpoch=useRef(0),readController=useRef<AbortController|null>(null);
 const proposedDates=useRef<HTMLDetailsElement>(null);
 const load=useCallback(async()=>{
  readController.current?.abort();
  const controller=new AbortController();readController.current=controller;
  const signal=controller.signal;
  const timeout=window.setTimeout(()=>controller.abort(),planningReadDeadline);
  const planningApi={...api,project:(id:string)=>api.project(id,signal),pages:()=>api.pages(signal)};
  const token=++loadEpoch.current;setLoading(true);setError('');
  try{
   const details=await loadPlanningProjects(ids,async id=>projectOf(await planningApi.project(id)));
   if(!alive.current||token!==loadEpoch.current)return;
   setProjects(details.projects);
   const failures:string[]=details.failed?['Certains dossiers n’ont pas pu être chargés. Les dates disponibles restent affichées.']:[];
   const editable=new Set(details.projects.filter(project=>canWrite&&project.can_edit===true).map(project=>project.id));
   const confirmed=details.projects.filter(project=>project.actions.length>0).map(project=>project.id);
   const loads=await Promise.allSettled([
    loadNativeActions(planningApi,ids.filter(id=>editable.has(id)),true,confirmed),
    loadNativeActions(planningApi,ids.filter(id=>!editable.has(id)),false,confirmed),
   ]);
   if(loads.some(result=>result.status==='rejected'))failures.push('Certaines actions n’ont pas pu être chargées. Réessayez.');
   if(!alive.current||token!==loadEpoch.current)return;
   setItems(readPlanningActions(ids,trial));
   setError(signal.aborted?'Le serveur met trop de temps à répondre. Les dates disponibles restent affichées.':failures.join(' '));
   setLoading(false);
  }finally{
   window.clearTimeout(timeout);
   if(readController.current===controller)readController.current=null;
  }
 },[api,ids,canWrite,trial]);
 useEffect(()=>{
  alive.current=true;void load();
  const changed=()=>{if(alive.current)setItems(readPlanningActions(ids,trial));};
  window.addEventListener('travaux:native-actions',changed);
  window.addEventListener(planningTrialEvent,changed);
  const unregister=registerPreserver(async()=>{if(pending.current)throw Error('Attendez l’enregistrement des dates avant de quitter le planning.');await flushNativeActions();},()=>pending.current);
  return()=>{alive.current=false;loadEpoch.current++;readController.current?.abort();window.removeEventListener('travaux:native-actions',changed);window.removeEventListener(planningTrialEvent,changed);unregister();};
 },[ids,load,trial]);
 const actions=items.filter(action=>ids.includes(action.projectId)&&(!filter||action.projectId===filter)),planned=actions.filter(action=>scheduleOf(action)),unplanned=actions.filter(action=>!scheduleOf(action));
 const groups=state.projects.filter(project=>!filter||project.id===filter).map(base=>({project:projects.find(project=>project.id===base.id)||{id:base.id,name:base.title,reference:base.ref,facts:[],pending:[]},actions:actions.filter(action=>action.projectId===base.id),deadline:base.deadline}));
 const scenarioDay=municipalScenarioDay(session);
 const month=chosenMonth??initialPlanningMonth(route,scenarioDay?new Date(scenarioDay+'T12:00:00'):new Date(),loading?[]:groups,session?.public_demo===true);
 const dossierMilestones=groups.flatMap(group=>planningMilestones(group.project,group.deadline).map(item=>({project:group.project,item})));
 const proposals=groups.flatMap(({project})=>project.pending.filter(item=>item.kind==='date'&&validDay(item.value)&&['delivery_date','deadline','acceptance_date'].includes(item.field)).map(item=>({project,item})));
 const projectFilter=<label className="planning-project-filter"><span className="sr-only">Chantier</span><select aria-label="Chantier du planning" value={filter} onChange={event=>setFilter(event.target.value)}><option value="">Tous les chantiers</option>{state.projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select></label>;
 const editableProjects=new Set(projects.filter(project=>ids.includes(project.id)&&(trial?canTrialPlanProject(project):canWrite&&project.can_edit===true)).map(project=>project.id));
 const canEditAction=(action:NativeAction)=>editableProjects.has(action.projectId);
 const editableActions=actions.filter(canEditAction);
 const canEditSelection=selected?canEditAction(selected):editableActions.length>0;
 const open=(action:NativeAction)=>{if(pending.current)return;setDialogOpen(true);setSelected(action);setStart(action.start||'');setEnd(action.due||'');setProgress(typeof action.progress==='number'?String(action.progress):'');setOwner(action.owner);setStatus(action.status);setFormError('');};
 const openSource=(id:string)=>setSource({id,focus:document.activeElement instanceof HTMLElement?document.activeElement:null});
 async function commit(action:NativeAction,patch:Record<string,string|number>,dialog=false){
  if(!canEditAction(action)||pending.current)return;
  pending.current=true;setBusy(true);setFormError('');setSaveStatus(null);
  try{
   await savePlanningAction(api,action,patch,trial);
   setItems(readPlanningActions(ids,trial));
   setSaveStatus({message:trial?'Dates d’essai enregistrées dans cet onglet.':'Dates enregistrées.'});
   if(dialog){setSelected(null);setDialogOpen(false);}
   if(!trial)void refresh().catch(()=>{});
  }catch(failure){
   const message=failure instanceof Error?failure.message:'Les dates n’ont pas été enregistrées.';
   if(dialog)setFormError(message);else setSaveStatus({message,error:true});
  }finally{pending.current=false;if(alive.current)setBusy(false);}
 }
 async function save(){
  if(!selected||!canEditSelection||pending.current)return;
  let patch:Record<string,string|number>;
  try{patch=scheduleFormPatch(selected,start,end,progress,owner,status);}catch(failure){setFormError(failure instanceof Error?failure.message:'Vérifiez les dates.');return;}
  await commit(selected,patch,true);
 }
 function resetTrial(){
  try{resetPlanningTrial(ids);setSaveStatus({message:'Dates d’origine rétablies.'});}
  catch(failure){setSaveStatus({message:failure instanceof Error?failure.message:'Les dates d’essai n’ont pas pu être réinitialisées.',error:true});}
 }
 function showProposedDates(){
  const details=proposedDates.current;
  if(!details)return;
  details.open=true;
  details.querySelector('summary')?.focus();
 }
 return <main className="content planning-section global-planning">
  <header className="page-heading global-planning-title"><h1>{activeCommissionId==='commission-3'?'Planning Travaux':'Planning'}</h1>{editableActions.length>0&&<Button size="sm" disabled={busy} onClick={()=>{setSelected(null);setFormError('');setDialogOpen(true);}}><CalendarDays size={15}/>Planifier une action</Button>}</header>
  <div className="global-planning-controls">
   <div className="planning-view-switch" aria-label="Présentation du planning">
    <Button size="sm" variant={view==='timeline'?'secondary':'ghost'} aria-pressed={view==='timeline'} onClick={()=>chooseView('gantt')}><ChartGantt size={15}/>Gantt</Button>
    <Button size="sm" variant={view==='list'?'secondary':'ghost'} aria-pressed={view==='list'} onClick={()=>chooseView('list')}><List size={15}/>Liste</Button>
   </div>
   {projectFilter}
   <Button variant="outline" size="icon" aria-label="Actualiser le planning" disabled={loading||busy} onClick={()=>void load()}><RefreshCw size={16}/></Button>
   {proposals.length>0&&<Button size="sm" variant="outline" className="global-planning-proposals" onClick={showProposedDates}><ClipboardList size={15}/>{proposals.length} {proposals.length===1?'date à vérifier':'dates à vérifier'}</Button>}
  </div>
  {trial&&<div className="global-planning-trial">
   <p>Déplacez les barres pour essayer le Gantt. Les dates d’essai sont conservées dans cet onglet.</p>
   {hasPlanningTrialChanges(ids)&&<Button size="sm" variant="outline" disabled={busy} onClick={resetTrial}><RotateCcw size={14}/>Réinitialiser les dates d’essai</Button>}
  </div>}
  {busy&&<p className="planning-status" role="status">Enregistrement des dates…</p>}
  {saveStatus&&<p className={saveStatus.error?'form-error':'planning-status'} role={saveStatus.error?'alert':'status'}>{saveStatus.message}</p>}
  {loading&&<p className="planning-status" role="status">Chargement des plannings enregistrés…</p>}{error&&<div className="form-error" role="alert">{error} <Button variant="link" onClick={()=>void load()}>Réessayer</Button></div>}
  {view==='timeline'&&<PlanningTimeline groups={groups} month={month} onMonth={setMonth} onAction={open} onSource={openSource} canWrite={editableActions.length>0} canEditAction={canEditAction} onScheduleChange={commit} saving={busy||loading} loading={loading} unavailable={Boolean(error)} scenarioDay={scenarioDay}/>}
  {view==='list'&&<div className="planning-action-list" aria-label="Actions planifiées">{planned.map(action=><article key={action.id} data-planning-row={action.id}><div><Button variant="link" onClick={()=>open(action)}>{action.title}</Button><p><a href={`#/chantiers/${encodeURIComponent(action.projectId)}?view=planning`}>{state.projects.find(project=>project.id===action.projectId)?.title}</a></p><p>{action.owner||'À attribuer'} · {action.status||'Statut non renseigné'}</p></div><span>{formatDate(action.start||'')} → {formatDate(action.due)}</span><span>{typeof action.progress==='number'?`${action.progress} %`:'Avancement non renseigné'}</span><Button variant="outline" size="sm" onClick={()=>open(action)}>{canEditAction(action)?'Modifier':'Consulter'}</Button></article>)}{!loading&&!error&&!planned.length&&<p className="planning-status">Aucune action avec début et fin pour cette sélection.</p>}</div>}
  {view==='list'&&dossierMilestones.length>0&&<section className="planning-dossier-dates"><h2>Dates des dossiers</h2><div className="planning-action-list">{dossierMilestones.map(({project,item})=><article key={`${project.id}:${item.id}`}><div><a href={`#/chantiers/${encodeURIComponent(project.id)}?view=planning`}>{project.name}</a><p>{item.label}</p></div><span>{formatDate(item.date)}</span>{item.sourceId&&<Button variant="link" onClick={()=>openSource(item.sourceId!)}>Source</Button>}</article>)}</div></section>}
  {proposals.length>0&&<details className="planning-pending" ref={proposedDates}><summary>{proposals.length} date{proposals.length>1?'s':''} à confirmer</summary><ul>{proposals.map(({project,item})=><li key={item.id}><span>{project.name} · {item.label} proposée : {formatDate(String(item.value))}</span><Button variant="link" size="sm" onClick={()=>openSource(item.source_id)}>Examiner l’annonce</Button></li>)}</ul></details>}
  {unplanned.length>0&&<section className="planning-unplanned"><div className="section-heading"><h2>Dates à compléter <span>{unplanned.length}</span></h2></div><div className="planning-action-list">{unplanned.map(action=><article key={action.id} data-unplanned-row={action.id}><div><strong>{action.title}</strong><p>{state.projects.find(project=>project.id===action.projectId)?.title} · {action.owner||'À attribuer'}</p></div><span>{validDay(action.due)?`Échéance : ${formatDate(action.due)}`:'Échéance non renseignée'}</span><Button variant="outline" size="sm" disabled={busy} onClick={()=>open(action)}>{canEditAction(action)?'Planifier':'Consulter'}</Button></article>)}</div></section>}
  <PlanningActionDialog open={dialogOpen} items={selected&&!canEditSelection?[selected]:editableActions} projects={selected&&!canEditSelection?state.projects.filter(project=>project.id===selected.projectId):state.projects.filter(project=>editableProjects.has(project.id)&&(!filter||project.id===filter))} selected={selected} canWrite={canEditSelection} trial={trial} busy={busy} start={start} end={end} progress={progress} owner={owner} status={status} error={formError} onSelect={open} onClearSelection={()=>{setSelected(null);setFormError('');}} onStart={setStart} onEnd={setEnd} onProgress={setProgress} onOwner={setOwner} onStatus={setStatus} onSave={save} onClose={()=>{setSelected(null);setDialogOpen(false);}} onSource={openSource}/>
  <SourcePreview api={api} sourceId={source?.id||null} returnFocus={source?.focus||null} onClose={()=>setSource(null)}/>
 </main>;
}
