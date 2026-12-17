import {useEffect,useState,lazy,Suspense} from 'react';
import {cachedNativeActions,loadNativeActions,type NativeAction} from './native-actions';
import {Link} from '@tanstack/react-router';
import {Plus,Search,LayoutGrid,List,ArrowUpRight,CalendarDays,HardHat,ArrowRight,Landmark,MapPin,FolderOpen,CheckSquare,GraduationCap,ScrollText,Download} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {formatDate} from './model';
import {canCreateProject} from './access-management-model.mjs';
import {presentationForCommission,projectViewForCommission} from './commission-presentation.mjs';
import {preservePanels} from './panel-lifecycle';
import {Actions as CommissionActions} from './Actions';
import {useOrganizationModules} from './organization-modules-context';
import {WorkbookImport} from './WorkbookImport';
import {actionHref} from './action-links';
import './project-tracking.css';

const ArbitrationPanel = lazy(() => import('../finances/ArbitrationPanel').then(m => ({ default: m.ArbitrationPanel })));
const GeoMap = lazy(() => import('../urbanisme/GeoMap').then(m => ({ default: m.GeoMap })));
const SchoolCampaignPanel = lazy(() => import('../enfance/SchoolCampaignPanel').then(m => ({ default: m.SchoolCampaignPanel })));
const SessionManager = lazy(() => import('../seances/SessionManager').then(m => ({ default: m.SessionManager })));
const CommissionAgenda = lazy(() => import('./Agenda').then(m => ({default:m.Agenda})));
const legacyViews:Record<string,string>={'#/urbanisme':'map','#/enfance':'campaigns','#/culture':'agenda'};
const requestedView=()=>{
 const [path,query='']=window.location.hash.split('?');
 return new URLSearchParams(query).get('view')||legacyViews[path]||null;
};
const viewLabels:Record<string,string>={projects:'Dossiers',arbitration:'Arbitrages financiers',map:'Carte du territoire',agenda:'Agenda',actions:'Actions',campaigns:'Campagnes scolaires',sessions:'Séances'};
const viewIcons={projects:FolderOpen,arbitration:Landmark,map:MapPin,agenda:CalendarDays,actions:CheckSquare,campaigns:GraduationCap,sessions:ScrollText};

export function Projects(){
 const {state,api,createProject,bootstrap,session,activeCommissionId}=useWorkspace();
 const {hasModule}=useOrganizationModules();
 const [nativeRows,setNativeRows]=useState<NativeAction[]>(()=>cachedNativeActions(state.projects.map(project=>project.id))),[nativeState,setNativeState]=useState<'loading'|'ready'|'error'>('loading');
 const canWrite=bootstrap?.permissions?.workspace?.write===true;
 useEffect(()=>{let alive=true;const ids=state.projects.map(project=>project.id);const update=()=>{if(alive)setNativeRows(cachedNativeActions(ids));};setNativeState('loading');void loadNativeActions(api,ids,canWrite,[...new Set(state.actions.map(action=>action.projectId))]).then(()=>{update();if(alive)setNativeState('ready');}).catch(()=>{if(alive)setNativeState('error');});window.addEventListener('travaux:native-actions',update);return()=>{alive=false;window.removeEventListener('travaux:native-actions',update);};},[api,canWrite,state.projects.map(project=>project.id).join('|'),state.actions.map(action=>action.id).join('|')]); const [search,setSearch]=useState(''),[filter,setFilter]=useState('Tous les chantiers'),[view,setView]=useState('list'),[create,setCreate]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [tabSelection,setTabSelection]=useState(()=>({commissionId:activeCommissionId,view:requestedView()})),[switching,setSwitching]=useState(false);
 const [projectOwner,setProjectOwner]=useState(''),[sort,setSort]=useState<'usual'|'ascending'|'descending'>('usual');
 const presentation=presentationForCommission(activeCommissionId);
 const allowedViews=(presentation.views as string[]).filter(v=>{
  if(v==='arbitration'&&!hasModule('finances_m57'))return false;
  if(v==='sessions'&&!hasModule('conseil_seances'))return false;
  if(v==='campaigns'&&!hasModule('enfance_ccas'))return false;
  if(v==='map'&&!hasModule('urbanisme_ads'))return false;
  return true;
 });
 const effectiveViews=allowedViews.length>0?allowedViews:['projects'];
 const isExplicitChantiers=typeof window!=='undefined'&&window.location.hash.startsWith('#/chantiers');
 const rawPageTab=isExplicitChantiers?(tabSelection.view||'projects'):projectViewForCommission(activeCommissionId,tabSelection.commissionId===activeCommissionId?tabSelection.view:null);
 const pageTab=effectiveViews.includes(rawPageTab)?rawPageTab:(effectiveViews[0]||'projects');
 const selectTab=async(view:string|null)=>{if(switching)return;setSwitching(true);try{await preservePanels();setTabSelection({commissionId:activeCommissionId,view});setError('');}catch(failure){setError(failure instanceof Error?failure.message:'La vue ne peut pas être changée. Votre saisie reste disponible.');}finally{setSwitching(false);}};
 useEffect(()=>{const onHash=()=>{void selectTab(requestedView());};window.addEventListener('hashchange',onHash);return()=>window.removeEventListener('hashchange',onHash);},[activeCommissionId,switching]);
 const isUrbanisme=activeCommissionId==='commission-3';
 const itemName=isUrbanisme?'chantier':'dossier',itemNames=isUrbanisme?'chantiers':'dossiers';
 const canCreate=session?.public_demo!==true&&canCreateProject(bootstrap);
 const projects=state.projects.filter(p=>[p.title,p.ref,p.location,p.owner,p.company,p.requester,p.category,p.priority].filter(Boolean).join(' ').toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr'))&&(filter==='Tous les chantiers'||p.status===filter)&&(projectOwner==='unassigned'?!p.owner:!projectOwner||projectOwner===`owner:${p.owner}`));
 const exportCsv=()=>{
  const escapeCsv=(val:unknown)=>`"${String(val??'').replace(/"/g,'""')}"`;
  const rows=[['Référence','Titre','Statut','Responsable','Échéance'].join(';')];
  for(const p of projects){
   rows.push([escapeCsv(p.ref),escapeCsv(p.title),escapeCsv(p.status),escapeCsv(p.owner||'À attribuer'),escapeCsv(p.deadline||p.delivery||'')].join(';'));
  }
  const blob=new Blob(['\uFEFF'+rows.join('\r\n')],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=`dossiers-${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
 };
 const owners=[...new Set(state.projects.map(project=>project.owner).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
 if(sort!=='usual')projects.sort((a,b)=>{
  const first=a.deadline||a.delivery,second=b.deadline||b.delivery;
  if(!first||!second)return Number(Boolean(second))-Number(Boolean(first));
  return sort==='ascending'?first.localeCompare(second):second.localeCompare(first);
 });
 const scopedProjects=new Map(projects.map(project=>[project.id,project]));
 const pending=state.projects.reduce((count,project)=>count+project.pendingCount,0);
 const upcoming=nativeRows.filter(action=>scopedProjects.has(action.projectId)&&action.status!=='Terminé').sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')).slice(0,3);
 const Page=pageTab==='agenda'?'section':'main';
 const worksList=isUrbanisme&&pageTab==='projects';
 return <Page className="content projects-page"><div className="page-heading"><div><h1 className="font-serif text-2xl sm:text-[28px] font-normal tracking-tight text-[#171614]">{worksList?'Chantiers':isExplicitChantiers?'Chantiers communaux':presentation.title}</h1>{worksList&&<p>{presentation.title}</p>}{effectiveViews.length>1&&<nav className="flex flex-wrap gap-2 mt-2" aria-label={isUrbanisme?'Vues Travaux et Urbanisme':'Vues du profil'}>{effectiveViews.map(tab=>{const Icon=viewIcons[tab as keyof typeof viewIcons];return <Button key={tab} variant={pageTab===tab?'secondary':'ghost'} size="sm" aria-pressed={pageTab===tab} disabled={switching} onClick={()=>void selectTab(tab)}><Icon size={14}/>{isUrbanisme&&tab==='projects'?'Chantiers':viewLabels[tab]}</Button>;})}</nav>}</div></div>
 {error&&!create&&<p className="form-error" role="alert">{error}</p>}
 {pageTab==='arbitration'?<Suspense fallback={<p role="status">Chargement des arbitrages…</p>}><ArbitrationPanel/></Suspense>:pageTab==='map'?<Suspense fallback={<p role="status">Chargement de la carte…</p>}><GeoMap/></Suspense>:(pageTab as string)==='campaigns'?<Suspense fallback={<p role="status">Chargement de la campagne…</p>}><SchoolCampaignPanel/></Suspense>:(pageTab as string)==='sessions'?<Suspense fallback={<p role="status">Chargement des séances…</p>}><SessionManager/></Suspense>:pageTab==='agenda'?<Suspense fallback={<p role="status">Chargement de l’agenda…</p>}><CommissionAgenda hideHeading/></Suspense>:pageTab==='actions'?<Suspense fallback={<p role="status">Chargement des actions…</p>}><CommissionActions/></Suspense>:<>
 <div className="projects-toolbar">
  <div className="projects-filter-group">
   <label className="projects-search search-field">
    <Search size={15} aria-hidden="true"/><span className="sr-only">Rechercher un {itemName}</span>
    <input placeholder={'Rechercher un '+itemName+'…'} value={search} onChange={event=>setSearch(event.target.value)}/>
   </label>
   <select value={filter} onChange={event=>setFilter(event.target.value)} aria-label="Filtrer par statut">
    <option value="Tous les chantiers">Tous les statuts</option>
    {[...new Set(state.projects.map(project=>project.status).filter(Boolean))].map(status=><option key={status}>{status}</option>)}
   </select>
   <select value={projectOwner} onChange={event=>setProjectOwner(event.target.value)} aria-label="Filtrer par responsable">
    <option value="">Tous les responsables</option>
    {owners.map(owner=><option key={owner} value={'owner:'+owner}>{owner}</option>)}
    {state.projects.some(project=>!project.owner)&&<option value="unassigned">À attribuer</option>}
   </select>
   <select value={sort} onChange={event=>setSort(event.target.value as typeof sort)} aria-label="Trier par échéance">
    <option value="usual">Ordre habituel</option>
    <option value="ascending">Échéance croissante</option>
    <option value="descending">Échéance décroissante</option>
   </select>
  </div>
  <div className="projects-display-group">
   <div className="view-switch" aria-label="Présentation des dossiers">
    <Button variant={view==='list'?'secondary':'ghost'} size="sm" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={15} aria-hidden="true"/>Liste</Button>
    <Button variant={view==='grid'?'secondary':'ghost'} size="sm" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><LayoutGrid size={15} aria-hidden="true"/>Fiches</Button>
   </div>
   <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="text-xs border-[#DDD7CB] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614]">
    <Download size={14} aria-hidden="true"/><span>Exporter CSV</span>
   </Button>
   <WorkbookImport/>
   {canCreate&&<Button size="sm" onClick={()=>setCreate(true)}><Plus size={16}/><span>Nouveau</span></Button>}
  </div>
 </div>
 <div className="projects-results">
  <p role="status">{projects.length} {projects.length===1?itemName:itemNames}{projects.length!==state.projects.length?` sur ${state.projects.length}`:''}</p>
  {pending>0&&<Link to="/review" className="projects-review-link">{pending} {pending===1?'proposition à vérifier':'propositions à vérifier'} <ArrowRight size={14} aria-hidden="true"/></Link>}
 </div>
 <div className="projects-workbench">
  <div>
   <div className={view==='grid'?'project-grid':'project-list'}>
    {view==='list'&&<div className="project-table-head" aria-hidden="true"><span>{isUrbanisme?'CHANTIER':'DOSSIER'}</span><span>STATUT</span><span>RESPONSABLE</span><span>PROCHAINE ÉCHÉANCE</span><span/></div>}
    {projects.map(project=><Link key={project.id} to="/chantiers/$id" params={{id:project.id}} search={project.ref.startsWith('XLSX-')?{view:'page'} as any:undefined} className="project-row">
     <div className="project-name"><span className="project-symbol">{isUrbanisme?<HardHat size={19}/>:<FolderOpen size={19}/>}</span><div><strong>{project.title}</strong><small>{project.ref}<span>·</span>{project.location.split(' · ')[0]||project.category||'Dossier municipal'}</small></div></div>
     <div><span className={'status-pill '+(project.status==='Terminé'?'done':['À préparer','En attente'].includes(project.status)?'waiting':'progress')}><span/>{project.status||'Statut non renseigné'}</span></div>
     <div className="owner">{project.initials&&<span className="avatar">{project.initials}</span>}<span>{project.owner||'À attribuer'}</span></div>
     <div className="due"><CalendarDays size={15} aria-hidden="true"/>
      {project.deadline||project.delivery?<time dateTime={project.deadline||project.delivery}>{formatDate(project.deadline||project.delivery,'—',true)}</time>:<span>Pas d’échéance</span>}
      {project.deadline?<small>Échéance du dossier</small>:project.delivery&&<small>{project.storyline&&project.ref==='TRV-2026-042'?'Livraison du portail':'Échéance prévue'}</small>}
     </div>
     <ArrowUpRight size={16} className="row-arrow" aria-hidden="true"/>
    </Link>)}
   </div>{!projects.length&&<p className="empty">Aucun {itemName} ne correspond à votre recherche.</p>}
  </div>
  {projects.length>0&&<aside className="projects-upcoming" aria-labelledby="projects-upcoming-title">
   <div className="projects-upcoming-heading"><h2 id="projects-upcoming-title">Actions à suivre</h2><Link to="/actions">Voir tout <ArrowRight size={14} aria-hidden="true"/></Link></div>
   {upcoming.length>0?<ul>{upcoming.map(action=><li key={action.projectId+':'+action.id}>
    <a href={actionHref(action.projectId,action.id)}>
     <strong>{action.title}</strong>
     <span>{scopedProjects.get(action.projectId)?.title}</span>
     {action.due?<time dateTime={action.due}>{formatDate(action.due,'—',true)}</time>:<span>À planifier</span>}
    </a>
   </li>)}</ul>:<p className="settings-note">{nativeState==='loading'?'Chargement des actions…':nativeState==='error'?'Ouvrez Actions pour actualiser le suivi.':'Aucune action en attente pour ces '+itemNames+'.'}</p>}
  </aside>}
 </div>
 </>}
 <Dialog open={create&&canCreate} onOpenChange={value=>{if(!value||canCreate)setCreate(value);}}><DialogContent><DialogTitle>Nouveau {itemName}</DialogTitle><DialogDescription>Un dossier pour retrouver ses échanges, ses documents et son suivi.</DialogDescription><form className="form-stack" onSubmit={async event=>{event.preventDefault();if(!canCreate||busy)return;const data=new FormData(event.currentTarget);setBusy(true);setError('');try{await createProject({name:String(data.get('name')),reference:String(data.get('reference')),description:String(data.get('description')||''),location:String(data.get('location')||''),contractor:String(data.get('company')||''),delivery_date:String(data.get('date')||'')});setCreate(false);}catch(failure){setError(failure instanceof Error?failure.message:'Le dossier n’a pas pu être créé.');}finally{setBusy(false);}}}><label>Nom du {itemName}<input name="name" required maxLength={200} placeholder={`Nom du ${itemName}`}/></label><label>Référence du dossier<input name="reference" required maxLength={64} placeholder="Référence utilisée dans vos échanges"/></label><label>Localisation<input name="location" maxLength={200} required/></label><label>Entreprise<input name="company" maxLength={200}/></label><label>Échéance prévue<input type="date" name="date"/></label><label>Description<textarea name="description" maxLength={4000}/></label>{error&&<p className="form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy}><Plus/>{busy?'Création…':`Créer le ${itemName}`}</Button></form></DialogContent></Dialog>
 </Page>;
}
