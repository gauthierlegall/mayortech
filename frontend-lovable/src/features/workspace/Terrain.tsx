import {useEffect,useRef,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {ClipboardCheck,Plus,Check,ArrowRight,RefreshCw,Mic,WifiOff,CloudUpload,MapPin,TriangleAlert,Flag,ChevronDown,CalendarDays,FileText} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {formatDate} from './model';
import {cachedNativeActions,ensureFieldReportAction,type NativeAction} from './native-actions';
import {registerPreserver} from './panel-lifecycle';
import {fieldReportTitle,loadTerrainQueue,readFieldReports,saveTerrainQueue,submitTerrainQueue,terrainQueueStorageKey} from './terrain-sync.mjs';
import {actionHref} from './action-links';
import {SourcePreview} from './SourcePreview';
import './terrain.css';

interface FieldReport{id:string;project_id:string;kind:'Visite'|'Anomalie'|'Réserve';date:string;title:string;detail:string;author:string;status:'À traiter'|'Levée';revision:number;source_id:string;action_link:null|{page_id:string;database_id:string;row_id:string;source_key:string}}
type Draft={project_id:string;kind:FieldReport['kind'];date:string;title:string;detail:string;author:string};
type QueuedDraft=Draft&{client_id:string};
const errorText=(failure:unknown)=>failure instanceof Error?failure.message:'Le constat n’a pas pu être enregistré. Réessayez.';

export function Terrain(props:{projectId?:string}){
 const {session}=useWorkspace();
 const identity=JSON.stringify([session?.authenticated===true,session?.actor?.tenant_id||'',session?.actor?.actor_id||'',props.projectId||'']);
 const currentIdentity=useRef(identity);currentIdentity.current=identity;
 return <TerrainSession key={identity} {...props} isCurrentContext={()=>currentIdentity.current===identity}/>;
}
function TerrainSession({projectId,isCurrentContext}:{projectId?:string;isCurrentContext:()=>boolean}){
 const {state,api,bootstrap,session,refresh,activeCommissionId}=useWorkspace();
 const [create,setCreate]=useState(false),[filter,setFilter]=useState(projectId??'all'),[status,setStatus]=useState('all'),[selected,setSelected]=useState<FieldReport|null>(null),[reports,setReports]=useState<FieldReport[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[createError,setCreateError]=useState(''),[actionError,setActionError]=useState(''),[busy,setBusy]=useState(''),[retry,setRetry]=useState(0),[draft,setDraft]=useState<Draft|null>(null),[actionDue,setActionDue]=useState(''),[total,setTotal]=useState(0),[nativeRows,setNativeRows]=useState<NativeAction[]>([]);
 const [kindFilter,setKindFilter]=useState('all'),[expanded,setExpanded]=useState<string|null>(null),[source,setSource]=useState<{id:string;focus:HTMLElement}|null>(null);
 const alive=useRef(true),epoch=useRef(0),pending=useRef(false),clientId=useRef('');
 const [isOnline,setIsOnline]=useState(()=>typeof navigator!=='undefined'?navigator.onLine:true);
 const [simulatedOffline,setSimulatedOffline]=useState(false);
 const queueKey=terrainQueueStorageKey(session?.actor?.tenant_id||'',session?.actor?.actor_id||'');
 const [offlineQueue,setOfflineQueue]=useState<QueuedDraft[]>(()=>loadTerrainQueue(typeof window!=='undefined'?window.localStorage:null,queueKey));
 const [syncingOffline,setSyncingOffline]=useState(false);
 const [syncNotice,setSyncNotice]=useState('');
 const [syncError,setSyncError]=useState('');
 const [isListening,setIsListening]=useState(false);
 const recognitionRef=useRef<any>(null);
 const effectiveOffline=!isOnline||simulatedOffline;

 useEffect(()=>{
  saveTerrainQueue(typeof window!=='undefined'?window.localStorage:null,queueKey,offlineQueue);
 },[queueKey,offlineQueue]);

 useEffect(()=>{
  if(!effectiveOffline&&offlineQueue.length>0&&!pending.current){
   void syncOfflineReports();
  }
 },[effectiveOffline,offlineQueue.length]);

 useEffect(()=>{
  const handleOnline=()=>setIsOnline(true);
  const handleOffline=()=>setIsOnline(false);
  window.addEventListener('online',handleOnline);
  window.addEventListener('offline',handleOffline);
  return()=>{
   window.removeEventListener('online',handleOnline);
   window.removeEventListener('offline',handleOffline);
  };
 },[]);

 async function syncOfflineReports(){
  if(!canWrite||effectiveOffline||!offlineQueue.length||pending.current||!stillCurrent())return;
  pending.current=true;setSyncingOffline(true);setBusy('sync');setSyncNotice('');setSyncError('');
  let acknowledged=0;
  try{
   await submitTerrainQueue(offlineQueue,item=>api.createFieldReport(item),()=>stillCurrent(),item=>{
    acknowledged++;
    setOfflineQueue(items=>items.filter(draft=>draft.client_id!==item.client_id));
   });
   if(stillCurrent()&&acknowledged)setSyncNotice(`${acknowledged} constat(s) enregistré(s).`);
  }catch{
   if(stillCurrent())setSyncError('La synchronisation a été interrompue. Réessayez pour envoyer les constats restants.');
  }finally{
   pending.current=false;
   if(stillCurrent()){
    setSyncingOffline(false);setBusy('');
    if(acknowledged){setRetry(value=>value+1);void refresh().catch(()=>{});}
   }
  }
 }

 const toggleDictation=()=>{
  const SpeechRec=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
  if(isListening){
   if(recognitionRef.current){try{recognitionRef.current.stop();}catch{}}
   setIsListening(false);
   return;
  }
  if(SpeechRec){
   try{
    const rec=new SpeechRec();
    if(!('processLocally' in rec))throw Error();
    rec.processLocally=true;
    rec.lang='fr-FR';rec.continuous=true;rec.interimResults=false;
    rec.onresult=(ev:any)=>{
     if(!stillCurrent())return;
     const trans=Array.from(ev.results).slice(ev.resultIndex).filter((r:any)=>r.isFinal).map((r:any)=>r[0].transcript).join(' ').trim();
     if(trans)setDraft(d=>d?{...d,detail:(d.detail?d.detail+' ':'')+trans}:null);
    };
    rec.onend=()=>setIsListening(false);
    rec.onerror=()=>{
     setCreateError('La dictée locale est indisponible.');
     setIsListening(false);
    };
    recognitionRef.current=rec;
    rec.start();
    setIsListening(true);
   }catch{
    setCreateError('La dictée locale est indisponible.');
    setIsListening(false);
   }
  }else{
   setCreateError('La dictée locale est indisponible.');
  }
 };

 const stillCurrent=(token?:number)=>alive.current&&isCurrentContext()&&(token===undefined||token===epoch.current);
 const canWrite=bootstrap?.permissions?.workspace?.write===true&&session?.public_demo!==true;
 const committedScope=new Set(state.projects.map(project=>project.id));
 const requestedProject=projectId||(filter==='all'?undefined:filter);
 const hasFilters=(!projectId&&filter!=='all')||status!=='all'||kindFilter!=='all';
 const matchesFilters=(report:FieldReport)=>
  (!requestedProject||report.project_id===requestedProject)&&
  (status==='all'||report.status===status)&&
  (kindFilter==='all'||report.kind===kindFilter);
 const scopedReports=reports.filter(report=>committedScope.has(report.project_id));
 const visibleReports=scopedReports.filter(matchesFilters);
 const openCount=visibleReports.filter(report=>report.status==='À traiter').length;
 const memberNames=[...new Set(state.members.map(member=>member.name).filter(Boolean))];
 const authors=memberNames.length?memberNames:[String(session?.actor?.display_name||session?.actor?.actor_id||'Service travaux')];
 const projectName=(id:string)=>state.projects.find(project=>project.id===id)?.title||'Chantier';
 const upsert=(record:FieldReport)=>setReports(previous=>[record,...previous.filter(item=>item.id!==record.id)].filter(matchesFilters).sort((a,b)=>b.date.localeCompare(a.date)));
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;epoch.current++;recognitionRef.current?.abort();};},[]);
 useEffect(()=>registerPreserver(()=>{if(pending.current)throw Error('Attendez l’enregistrement du constat avant de quitter cette page.');},()=>pending.current),[]);
 useEffect(()=>{
  const token=++epoch.current;setLoading(true);setError('');
  api.fieldReports({project_id:requestedProject,status:status==='all'?undefined:status,kind:kindFilter==='all'?undefined:kindFilter})
   .then((value:{items:FieldReport[];total:number})=>{if(stillCurrent(token)){const {items,total}=readFieldReports(value);setReports(items);setTotal(total);}})
   .catch(()=>{if(stillCurrent(token)){setReports([]);setTotal(0);setError('La liste des constats n’a pas pu être chargée.');}})
   .finally(()=>{if(stillCurrent(token))setLoading(false);});
 },[api,requestedProject,status,kindFilter,retry]);
 useEffect(()=>{const changed=()=>{if(stillCurrent())setNativeRows(cachedNativeActions(state.projects.map(project=>project.id)));};changed();window.addEventListener('travaux:native-actions',changed);return()=>window.removeEventListener('travaux:native-actions',changed);},[state.projects]);
 function openCreate(){
  if(!draft){setDraft({project_id:projectId||(filter==='all'?state.projects[0]?.id||'':filter),kind:'Visite',date:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),title:'',detail:'',author:authors[0]||'Service travaux'});clientId.current=crypto.randomUUID();}
  setCreateError('');setCreate(true);
 }
 async function toggle(report:FieldReport){
  if(pending.current||!stillCurrent())return;const token=epoch.current;pending.current=true;setBusy(report.id);setError('');
  try{const record=await api.updateFieldReport(report.id,{expected_revision:report.revision,status:report.status==='Levée'?'À traiter':'Levée'}) as FieldReport;if(!stillCurrent(token))return;upsert(record);void refresh().catch(()=>{});}
  catch(failure){if(stillCurrent(token))setError(errorText(failure));}
  finally{pending.current=false;if(stillCurrent())setBusy('');}
 }
 async function refreshSelected(){
  if(!selected||pending.current||!stillCurrent())return;const token=epoch.current;setActionError('');
  try{const record=await api.fieldReport(selected.id) as FieldReport;if(!stillCurrent(token))return;setSelected(record);upsert(record);}
  catch(failure){if(stillCurrent(token))setActionError(errorText(failure));}
 }
 return <section className={projectId?'terrain-section':'content terrain-section'} data-unsaved={offlineQueue.length>0?'true':undefined}>
  {!projectId&&<div className="page-heading"><div><h1 className="font-serif text-2xl sm:text-[28px] font-normal tracking-tight text-[#171614]">Suivi terrain</h1></div></div>}
  {effectiveOffline ? (
    <div className="h-7 px-3 py-1 text-[11px] font-medium bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] mb-3 flex items-center gap-2 rounded">
      <WifiOff className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
      <span>Hors ligne{offlineQueue.length>0?` · ${offlineQueue.length} brouillon(s) dans cet écran`:''}</span>
      {simulatedOffline&&<Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-5 px-1.5 text-[10px] text-amber-900 hover:bg-amber-100 ml-auto"
        onClick={() => setSimulatedOffline(false)}
      >
        Repasser en ligne
      </Button>}
    </div>
  ) : (
    <div className="flex items-center justify-between mb-3">
      {syncNotice ? (
        <div className="flex items-center gap-2 px-3 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
          <span>{syncNotice}</span>
        </div>
      ) : <div />}
      <div className="flex items-center gap-2">
        {offlineQueue.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
            onClick={syncOfflineReports}
            disabled={syncingOffline}
          >
            <CloudUpload className="w-3.5 h-3.5 mr-1 text-[#B45309]" />
            {syncingOffline ? 'Synchronisation…' : `Synchroniser (${offlineQueue.length})`}
          </Button>
        )}
        {bootstrap?.access?.signature_simulation===true && new URLSearchParams(window.location.search || (window.location.hash.split('?')[1] || '')).get('debug') === '1' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-stone-500 hover:text-stone-700"
            onClick={() => setSimulatedOffline(true)}
            title="Simuler une coupure réseau pour tester le mode hors-ligne CTM"
          >
            <WifiOff className="w-3.5 h-3.5 mr-1" />
            Simuler Hors-ligne
          </Button>
        )}
      </div>
    </div>
  )}
  {syncError&&<p className="terrain-error" role="alert">{syncError}</p>}
  <div className="section-heading"><h2>{loading?'Constats terrain':`${visibleReports.length} ${visibleReports.length===1?'constat':'constats'}${openCount>0&&openCount===visibleReports.length?' à traiter':''}`}</h2><div className="terrain-heading-tools">
   {projectId&&<Button asChild variant="outline" size="sm"><a href={`#/agenda?project=${encodeURIComponent(projectId)}`}><CalendarDays size={15}/>Agenda du chantier</a></Button>}
   {canWrite&&<Button size="sm" disabled={Boolean(busy)||!state.projects.length} onClick={openCreate}><Plus/>Nouveau constat</Button>}
  </div></div>
  <div className="filterbar wrap terrain-filters">
   {!projectId&&<select aria-label="Chantier des constats" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Tous les chantiers</option>{state.projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select>}
   <select aria-label="Statut des constats" value={status} onChange={event=>setStatus(event.target.value)}><option value="all">Tous les statuts</option><option value="À traiter">À traiter</option><option value="Levée">Levés</option></select>
   <select aria-label="Type de constat" value={kindFilter} onChange={event=>setKindFilter(event.target.value)}><option value="all">Tous les types</option><option value="Visite">Visites</option><option value="Anomalie">Anomalies</option><option value="Réserve">Réserves</option></select>
  </div>
  {error&&<div className="terrain-error" role="alert"><p>{error}</p><Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={()=>setRetry(value=>value+1)}><RefreshCw size={14}/>Actualiser les constats</Button></div>}
  {loading&&<p className="muted-label" role="status">Chargement des constats…</p>}
  {!loading&&!visibleReports.length&&!error?<div className="terrain-empty"><ClipboardCheck size={32}/><h3>{hasFilters?'Aucun constat pour ces filtres':'Aucun constat enregistré'}</h3>{canWrite&&!hasFilters&&<p className="text-xs text-[#706B62]">Utilisez « Nouveau constat » ci-dessus pour enregistrer une observation.</p>}</div>:<div className="terrain-list">{visibleReports.map(report=>{
   const linked=report.action_link?nativeRows.find(action=>action.id===report.action_link!.row_id&&action.projectId===report.project_id):null;
   const KindIcon=report.kind==='Réserve'?Flag:report.kind==='Anomalie'?TriangleAlert:MapPin;
   const open=expanded===report.id;
   return <article key={report.id} className="terrain-row">
    <div className="terrain-kind-icon" aria-hidden="true"><KindIcon size={20}/></div>
    <div className="terrain-copy">
     <small>{report.kind} · <time dateTime={report.date}>{formatDate(report.date,'',true)}</time>{report.author&&` · ${report.author}`}</small>
     <div className="terrain-row-heading"><h3><button type="button" aria-expanded={open} aria-controls={`constat-${report.id}`} onClick={()=>setExpanded(open?null:report.id)}>{report.title}<ChevronDown size={15} aria-hidden="true"/></button></h3><span className={`status-pill ${report.status==='Levée'?'done':'waiting'}`}><span/>{report.status}</span></div>
     {!open&&report.detail&&<p className="terrain-excerpt">{report.detail}</p>}
     <div id={`constat-${report.id}`} hidden={!open}>
      <p>{report.detail}</p>
      <div className="terrain-detail-links">
       {!projectId&&<Link to="/chantiers/$id" params={{id:report.project_id}}>{projectName(report.project_id)}<ArrowRight size={14}/></Link>}
       {report.action_link&&<a href={actionHref(report.project_id,report.action_link.row_id)}>Action liée{linked?` · ${linked.title}`:''}<ArrowRight size={14}/></a>}
       {report.source_id&&<Button variant="outline" size="sm" onClick={event=>setSource({id:report.source_id,focus:event.currentTarget})}><FileText size={15}/>Lire la source</Button>}
      </div>
     </div>
    </div>
    {canWrite&&<div className="terrain-controls"><Button variant="outline" size="sm" disabled={Boolean(busy)||effectiveOffline} onClick={()=>void toggle(report)}>{report.status==='Levée'?'Rouvrir':<><Check/>Lever le constat</>}</Button>{!report.action_link&&<Button variant="ghost" size="sm" disabled={Boolean(busy)||effectiveOffline} onClick={()=>{setSelected(report);setActionDue(report.date);setActionError('');}}><Plus/>Créer une action</Button>}</div>}
   </article>;
  })}</div>}
  {activeCommissionId==='all'&&total>scopedReports.length&&!loading&&<p className="terrain-note">Affichage limité à {scopedReports.length} constats sur {total}. Choisissez un chantier ou un statut pour affiner.</p>}
  <SourcePreview api={api} sourceId={source?.id||null} onClose={()=>setSource(null)} returnFocus={source?.focus||null}/>
  <Dialog open={create&&canWrite} onOpenChange={open=>{if(!pending.current)setCreate(open);}}><DialogContent className="terrain-dialog"><DialogTitle>Nouveau constat terrain</DialogTitle><DialogDescription>Compte rendu de visite, anomalie ou réserve du chantier.</DialogDescription>{effectiveOffline&&<div className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] mt-2 mb-1"><WifiOff className="w-3.5 h-3.5 text-[#B45309] shrink-0"/><span>Gardez cet écran ouvert pour synchroniser le brouillon au retour du réseau.</span></div>}{draft&&<form className="form-stack" onSubmit={async event=>{
   event.preventDefault();if(!canWrite||pending.current||!stillCurrent())return;const token=epoch.current;pending.current=true;setBusy('create');setCreateError('');
   const reportDraft={...draft,title:fieldReportTitle(draft.detail,draft.title),client_id:clientId.current};
   if(effectiveOffline){
     setOfflineQueue(previous=>[...previous,reportDraft]);
     setCreate(false);setDraft(null);pending.current=false;setBusy('');return;
   }
   try{const record=await api.createFieldReport(reportDraft) as FieldReport;if(!stillCurrent(token))return;upsert(record);setCreate(false);setDraft(null);clientId.current='';setRetry(value=>value+1);void refresh().catch(()=>{});}
   catch(failure){if(stillCurrent(token))setCreateError(errorText(failure));}
   finally{pending.current=false;if(stillCurrent())setBusy('');}
  }}><label>Chantier<select value={draft.project_id} required disabled={Boolean(busy)||Boolean(projectId)} onChange={event=>setDraft({...draft,project_id:event.target.value})}>{state.projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
    <label>Type de constat<select aria-label="Type" value={draft.kind} disabled={Boolean(busy)} onChange={event=>setDraft({...draft,kind:event.target.value as Draft['kind']})}><option>Visite</option><option>Anomalie</option><option>Réserve</option></select></label>
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-medium text-stone-700">Constat / compte rendu</span>
        <Button type="button" variant="ghost" size="sm" onClick={toggleDictation} className={`h-7 px-2 text-xs flex items-center gap-1.5 rounded transition-colors ${isListening?'bg-emerald-50 text-emerald-800 border border-emerald-300':'text-stone-600 hover:bg-stone-100'}`} title={isListening?'Arrêter la dictée':'Activer la dictée vocale'}>
          {isListening?(<><Mic className="w-3.5 h-3.5 text-[#0F766E]"/><span className="text-[11px] font-semibold text-[#0F766E]">Écoute…</span></>):(<><Mic className="w-3.5 h-3.5 text-stone-500"/><span className="text-[11px]">Dictée</span></>)}
        </Button>
      </div>
      <textarea required rows={4} maxLength={20000} placeholder="Observations relevées sur le terrain..." value={draft.detail} disabled={Boolean(busy)} onChange={event=>setDraft({...draft,detail:event.target.value})}/>
    </div>
    <details className="pt-1 border-t border-[#DDD7CB]">
      <summary className="text-xs text-[#4D4942] hover:text-[#171614] font-medium cursor-pointer py-1">Options complémentaires (titre, date, auteur)</summary>
      <div className="space-y-2 pt-2">
        <label>Titre personnalisé<input maxLength={160} placeholder={fieldReportTitle(draft.detail)} value={draft.title} disabled={Boolean(busy)} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
        <div className="form-pair"><label>Date<input type="date" required value={draft.date} disabled={Boolean(busy)} onChange={event=>setDraft({...draft,date:event.target.value})}/></label><label>Auteur<select value={draft.author} disabled={Boolean(busy)} onChange={event=>setDraft({...draft,author:event.target.value})}>{authors.map(author=><option key={author}>{author}</option>)}</select></label></div>
      </div>
    </details>{createError&&<p className="form-error" role="alert">{createError} Votre saisie reste disponible.</p>}<Button type="submit" disabled={Boolean(busy)}>{busy==='create'?'Enregistrement…':'Enregistrer le constat'}</Button></form>}</DialogContent></Dialog>
  <Dialog open={Boolean(selected)} onOpenChange={open=>{if(!pending.current&&!open)setSelected(null);}}><DialogContent className="terrain-dialog"><DialogTitle>Créer une action liée</DialogTitle><DialogDescription>{selected?.title}</DialogDescription><form className="form-stack" onSubmit={async event=>{
   event.preventDefault();if(!selected||pending.current||!stillCurrent())return;const token=epoch.current;pending.current=true;setBusy('action');setActionError('');
   try{const link=await ensureFieldReportAction(api,selected,actionDue,()=>stillCurrent(token));if(!stillCurrent(token))return;const record=await api.linkFieldReportAction(selected.id,{...link,expected_revision:selected.revision}) as FieldReport;if(!stillCurrent(token))return;upsert(record);setSelected(null);void refresh().catch(()=>{});}
   catch(failure){if(stillCurrent(token))setActionError(errorText(failure));}
   finally{pending.current=false;if(stillCurrent())setBusy('');}
  }}><label>Échéance<input type="date" required value={actionDue} disabled={Boolean(busy)} onChange={event=>setActionDue(event.target.value)}/></label>{actionError&&<div className="terrain-error" role="alert"><p>{actionError}</p><Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={()=>void refreshSelected()}><RefreshCw size={14}/>Actualiser le constat</Button></div>}<Button type="submit" disabled={Boolean(busy)||Boolean(selected?.action_link)}><Plus/>{busy==='action'?'Création…':'Créer l’action'}</Button></form></DialogContent></Dialog>
 </section>;
}
