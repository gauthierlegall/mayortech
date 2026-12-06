import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,CalendarDays,ChartGantt,ChevronRight,FileText,HardHat,History,Landmark,MapPin,MessagesSquare,ListChecks,SlidersHorizontal,Star,HeartHandshake} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {useOrganizationModules} from './organization-modules-context';
import {projectViewIds,type ProjectView as Tab} from './project-views.mjs';
import {formatDate} from './model';
import {Mail} from './Mail';
import {SourcePreview} from './SourcePreview';
import {Actions} from './Actions';
import {Planning} from './Planning';
import {openAssistant} from './AssistantWidget';
import {HistoryPanel,ProposalPanel,SummaryDialog} from './ProjectPanels';
import {DocumentsPanel} from './DocumentsPanel';
import {candidateOf,documentOf,objectOf,projectOf,resultItems,type CandidateRecord,type DocumentRecord,type ProjectApi,type ProjectRecord} from './ProjectPanels.types';
import {dateLabel,displayValue,statusLabel} from '../../../../web/model.js';
import {preservePanels} from './panel-lifecycle';
import {cachedNativeActions,cachedNativeNotes,loadNativeActions,flushNativeActions,type NativeAction,type NativeNotesProjection} from './native-actions';
import {projectNotesPreview} from './project-notes-preview.mjs';
import {importedWorkbook} from './project-import-model.mjs';
import {projectSituation} from './project-situation.mjs';
import './project-situation.css';
import {actionHref} from './action-links';
import {WorkbookProjectContext} from './WorkbookProjectContext';
import {resolveDocumentCatalog,formatCatalogAmount,verifiedDocumentReview} from './document-catalog';
const BlockEditor=lazy(()=>import('./BlockEditor'));

const ProjectProperties=lazy(()=>import('./ProjectProperties').then(module=>({default:module.ProjectProperties})));
const Terrain=lazy(()=>import('./Terrain').then(module=>({default:module.Terrain})));
const CulturePanel=lazy(()=>import('../culture/CulturePanel').then(module=>({default:module.CulturePanel})));
const UrbanismePortsPanel=lazy(()=>import('../urbanisme/UrbanismePortsPanel').then(module=>({default:module.UrbanismePortsPanel})));
const SocialAidPanel=lazy(()=>import('../enfance/SocialAidPanel').then(module=>({default:module.SocialAidPanel})));
const readProperties=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('view')==='properties';
const labels = {
  notes:{name:'Situation',icon:FileText},actions:{name:'Actions',icon:ListChecks},planning:{name:'Planning',icon:ChartGantt},
  terrain:{name:'Suivi terrain',icon:HardHat},urbanisme:{name:'Urbanisme et ports',icon:MapPin},social:{name:'Enfance et solidarité',icon:HeartHandshake},
  culture:{name:'Réservations et budget',icon:Landmark},documents:{name:'Documents',icon:FileText},mail:{name:'Échanges',icon:MessagesSquare},
} satisfies Record<Tab,{name:string;icon:typeof FileText}>;
function situationValue(item:CandidateRecord){
  if(item.kind==='date'&&typeof item.value==='string')return formatDate(item.value,item.value,true);
  if(item.field==='budget_raw'&&typeof item.value==='string'){
    const amount=/^(\d{1,12}(?:[.,]\d{1,2})?)\s*(?:EUR|€)\s*(HT|TTC)$/i.exec(item.value.trim());
    if(amount)return `${new Intl.NumberFormat('fr-FR').format(Number(amount[1].replace(',','.')))} € ${amount[2].toLocaleUpperCase('fr')}`;
  }
  return displayValue(item.value);
}
function readView(){
  const params=new URLSearchParams(typeof location==='undefined'?'':location.hash.split('?')[1]||'');
  const view=params.get('view');
  return {
    tab:(view==='properties'?'notes':
         view==='culture'?'culture':
         view==='urbanisme'?'urbanisme':
         view==='social'?'social':
         (view==='terrain'||view==='map'||view==='sig')?'terrain':
         (view==='planning'||view==='gantt')?'planning':
         (view==='actions'||view==='table'||view==='kanban')?'actions':
         view==='documents'?'documents':
         (view==='exchanges'||view==='mail')?'mail':
         'notes') as Tab,
    actionView:(view==='kanban'?'kanban':'table') as 'table'|'kanban',
    mail:params.get('mail'),
    reviewDocument:view==='documents'?params.get('document'):null
  };
}

export function ProjectDetail({id}:{id:string}){
  const {state,api,refresh,bootstrap,session,toggleFavorite,activeCommissionId}=useWorkspace();
  const {hasModule}=useOrganizationModules();
  const matchingProject = state.projects.find(item => item.id === id || item.ref === id);
  const projectId = matchingProject?.id || '';
  const backend=api as ProjectApi;
  const refreshRef=useRef(refresh);refreshRef.current=refresh;
  const [project,setProject]=useState<ProjectRecord|null>(null),[documents,setDocuments]=useState<DocumentRecord[]>([]),[reviews,setReviews]=useState<CandidateRecord[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[partialError,setPartialError]=useState('');
  const [propertiesOpen,setPropertiesOpen]=useState(readProperties);
  const [view,setView]=useState(readView),[source,setSource]=useState<{id:string;focus:HTMLElement|null}|null>(null),[summariesOpen,setSummariesOpen]=useState(false),[summaryId,setSummaryId]=useState<string|null>(null),[navigationError,setNavigationError]=useState(''),[editing,setEditing]=useState(false);
  const epoch=useRef(0),mounted=useRef(true);
  const [nativeRows,setNativeRows]=useState<NativeAction[]>(()=>cachedNativeActions([projectId])),[nativeReady,setNativeReady]=useState(false),[actionsError,setActionsError]=useState(false);
  const [notesProjection,setNotesProjection]=useState<NativeNotesProjection>(()=>cachedNativeNotes(projectId));
  const [documentReviewRows,setDocumentReviewRows]=useState<unknown[]>([]);
  const tabs=projectViewIds(project??{},activeCommissionId,hasModule);
  const currentTab=tabs.includes(view.tab)?view.tab:'notes';
  const canWrite=Boolean(projectId&&project?.id===projectId&&project.can_edit!==false&&session?.public_demo!==true&&objectOf(objectOf(bootstrap?.permissions)['workspace'])['write']===true);
  useEffect(()=>{let active=true;const cached=cachedNativeActions([projectId]);setActionsError(false);setNativeReady(cached.length>0);setNativeRows(cached);setNotesProjection(cachedNativeNotes(projectId));const changed=()=>{if(active){setNativeRows(cachedNativeActions([projectId]));setNotesProjection(cachedNativeNotes(projectId));setNativeReady(true);}};window.addEventListener('travaux:native-actions',changed);if(projectId&&currentTab==='notes')void loadNativeActions(api,[projectId],canWrite).then(changed).catch(()=>{if(active){setNativeReady(true);setActionsError(true);setNotesProjection({status:'unavailable'});}});return()=>{active=false;window.removeEventListener('travaux:native-actions',changed);};},[api,projectId,canWrite,currentTab]);
  const overview=matchingProject || state.projects.find(item=>item.id===projectId);
  const accessKey=state.projects.map(item=>item.id).sort().join('|');
  const favorite=overview?.favorite===true;
  const reload=useCallback(async(global=false)=>{
    if(!projectId)return;
    const token=++epoch.current;
    const [detail,files,pending,decisions]=await Promise.allSettled([backend.project(projectId),backend.documents(projectId),backend.reviews(projectId),typeof api.documentReviews==='function'?api.documentReviews(projectId):Promise.resolve(null)]);
    if(!mounted.current||token!==epoch.current)return;
    if(detail.status==='rejected'){setError(detail.reason instanceof Error?detail.reason.message:'Le dossier ne peut pas être chargé. Réessayez.');setLoading(false);return;}
    try{
      const loaded=projectOf(detail.value);if(loaded.id!==projectId && loaded.reference!==id && loaded.id!==id)throw new Error('Le dossier reçu ne correspond pas au chantier demandé.');
      setProject(loaded);setError('');
      setDocuments(files.status==='fulfilled'?resultItems(files.value).map(documentOf).filter(file=>file.kind!=='email'&&file.kind!=='eml'):[]);
      setReviews(pending.status==='fulfilled'?resultItems(pending.value).map(candidateOf):loaded.pending);
      setDocumentReviewRows(decisions.status==='fulfilled'&&objectOf(decisions.value)['project_id']===projectId?resultItems(decisions.value):[]);
      setPartialError(files.status==='rejected'||pending.status==='rejected'?'Certaines pièces ou propositions n’ont pas pu être chargées. Réessayez pour disposer du dossier complet.':'');
      if(global)await refreshRef.current();
    }catch(failure){setError(failure instanceof Error?failure.message:'Le dossier reçu est incomplet.');}
    finally{if(mounted.current&&token===epoch.current)setLoading(false);}
  },[backend,projectId,id]);
  useEffect(()=>{const changed=(event:Event)=>{if(event instanceof CustomEvent&&objectOf(event.detail)['projectId']===projectId)void reload(true);};window.addEventListener('travaux:document-decision',changed);return()=>window.removeEventListener('travaux:document-decision',changed);},[projectId,reload]);
  useEffect(()=>{
    const changed=async(event:Event)=>{
      if(!(event instanceof CustomEvent)||objectOf(event.detail)['projectId']!==projectId)return;
      try{await preservePanels();await reload(false);if(event.type==='travaux:assistant-change'&&objectOf(event.detail)['operation']==='action')await loadNativeActions(api,[projectId],canWrite);}
      catch(failure){if(mounted.current)setNavigationError(failure instanceof Error?failure.message:'Le dossier a changé. Enregistrez vos saisies puis rechargez-le.');}
    };
    window.addEventListener('travaux:assistant-change',changed);window.addEventListener('travaux:documents-changed',changed);
    return()=>{window.removeEventListener('travaux:assistant-change',changed);window.removeEventListener('travaux:documents-changed',changed);};
  },[projectId,reload,api,canWrite]);
  useEffect(()=>{mounted.current=true;setProject(null);setLoading(true);setView(readView());setPropertiesOpen(readProperties());setEditing(false);void reload();return()=>{mounted.current=false;epoch.current++;};},[projectId,reload]);
  useEffect(()=>{void reload();},[accessKey,reload]);
  useEffect(()=>{const changed=()=>{setView(readView());if(readProperties())setPropertiesOpen(true);};window.addEventListener('hashchange',changed);return()=>window.removeEventListener('hashchange',changed);},[]);
  async function changeTab(tab:Tab,actionView=view.actionView,mail:string|null=null){
    if(!tabs.includes(tab))return false;
    setNavigationError('');
    try{await preservePanels();setView({tab,actionView,mail,reviewDocument:null});const query=new URLSearchParams({view:tab==='social'?'social':tab==='culture'?'culture':tab==='urbanisme'?'urbanisme':tab==='planning'?'planning':tab==='terrain'?'terrain':tab==='notes'?'page':tab==='actions'?actionView:tab==='mail'?'exchanges':'documents'});if(mail)query.set('mail',mail);history.replaceState(null,'',`#/chantiers/${encodeURIComponent(id)}?${query}`);return true;}catch(failure){setNavigationError(failure instanceof Error?failure.message:'Les dernières modifications doivent être enregistrées avant de changer de vue.');return false;}
  }
  function dismissReviewDocument(){
    const [path,query]=location.hash.split('?');
    const params=new URLSearchParams(query);
    params.delete('document');
    history.replaceState(history.state,'',params.size?`${path}?${params}`:path);
    setView(current=>({...current,reviewDocument:null}));
  }
  async function toggleProperties(){try{await preservePanels();setPropertiesOpen(!propertiesOpen);if(!propertiesOpen)requestAnimationFrame(()=>document.getElementById('project-properties-form')?.focus());setNavigationError('');}catch(failure){setNavigationError(failure instanceof Error?failure.message:'Enregistrez les propriétés avant de fermer ce panneau.');}}
  const openSource=(sourceId:string)=>setSource({id:sourceId,focus:document.activeElement instanceof HTMLElement?document.activeElement:null});
  const openMail=(mailId:string)=>{void changeTab('mail',view.actionView,mailId);};
  async function openCulture(){
    if(await changeTab('culture'))document.getElementById('project-tab-culture')?.focus();
  }
  const onChanged=useCallback(()=>{setNavigationError('');return reload(true);},[reload]);
  const onNativeSaved=useCallback(()=>{void reload(false);void loadNativeActions(api,[projectId],false).catch(()=>setNotesProjection({status:'unavailable'}));},[reload,api,projectId]);
  if(!matchingProject){
    return <main className="content detail-page">
      <a href="#/dossiers" className="back-link"><ArrowLeft size={15}/>Retour aux dossiers</a>
      <h1>Dossier indisponible dans ce profil</h1>
      <p>Choisissez un profil autorisé ou revenez à la liste des dossiers.</p>
    </main>;
  }
  if(loading&&!project)return <main className="content detail-page"><p role="status">Ouverture du dossier…</p></main>;
  if(!project)return <main className="content detail-page"><a href="#/dossiers" className="back-link"><ArrowLeft size={15}/>Tous les chantiers</a><h1>Le dossier ne peut pas être ouvert</h1><p role="alert">{error||'Ce chantier est introuvable dans votre espace.'}</p><Button onClick={()=>void reload()}>Réessayer</Button></main>;
  const fact=(field:string)=>project.facts.find(item=>item.field===field);
  const delivery=fact('delivery_date'),company=fact('contractor'),locationFact=fact('location'),owner=fact('owner');
  const workbookSource=importedWorkbook(project.notes);
  const next=[...nativeRows].filter(row=>row.title&&row.status!=='Terminé').sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||Number(b.priority==='Haute')-Number(a.priority==='Haute')||a.title.localeCompare(b.title,'fr'))[0];
  const summaries=[...project.summaries].sort((a,b)=>b.version-a.version);
  const latest=summaries[0];
  const {summary:currentSummary,facts:confirmed}=projectSituation(summaries,project.facts);
  const visibleFacts=confirmed.slice(0,6);
  const visibleFactSources=new Set(visibleFacts.map(item=>item.source_id));
  const catalogue=resolveDocumentCatalog(project,documents).items;
  const property=(key:string,fallback:string)=>typeof project.properties?.values[key]==='string'?project.properties.values[key] as string:fallback;
  const deadlineFact=fact('deadline');
  const deadline=property('deadline',overview?.deadline||(typeof deadlineFact?.value==='string'?deadlineFact.value:''));
  const deadlineText=formatDate(deadline,'',true);
  const proposedDeadline=reviews.find(item=>item.field==='deadline'&&item.kind==='date'&&typeof item.value==='string'&&formatDate(item.value,''));
  const category=fact('category'),categoryText=property('category',category?displayValue(category.value):overview?.category||''),locationText=property('location',locationFact?displayValue(locationFact.value):''),companyText=property('contractor',company?displayValue(company.value):'');const ownerText=property('service_owner',owner?displayValue(owner.value):overview?.owner||'');const initials=ownerText.trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase('fr');
  const notesPreview=projectNotesPreview(project.notes,project.sources,notesProjection),previewNotes=notesPreview.notes.slice(-3);
  const isWorks=project.commission_id==='commission-3'&&project.specialization==='travaux';
  const subject=isWorks?'chantier':'dossier';
  async function toggleNotes(){try{await preservePanels();await flushNativeActions();setEditing(value=>!value);setNavigationError('');}catch(failure){setNavigationError(failure instanceof Error?failure.message:'Enregistrez les notes avant de fermer l’éditeur.');}}
  return <main className="content detail-page">
    <a href="#/dossiers" className="back-link"><ArrowLeft size={15}/>{isWorks?'Tous les chantiers':'Tous les dossiers'}</a>
    <div className="detail-heading"><div className="project-symbol">{isWorks?<HardHat/>:<FileText/>}</div><div><span className="eyebrow">{project.reference}{categoryText?` · ${categoryText}`:''}</span><h1>{project.name||'Chantier sans nom'}</h1>{locationText&&<p><MapPin size={14}/>{locationText}</p>}</div><Button variant="outline" size="sm" title={favorite?'Retirer des favoris':'Ajouter aux favoris'} aria-pressed={favorite} onClick={()=>toggleFavorite(projectId)}><Star className={favorite?'favorite-star':''} aria-hidden="true"/>Favori</Button></div>
    <div className="detail-meta">
      <span className={`status-pill ${['completed','closed'].includes(project.status)?'done':'progress'}`}><span/>{statusLabel(project.status)}</span>
      {ownerText&&<span><span className="avatar small">{initials}</span>{ownerText}</span>}
      {deadlineText&&<span><CalendarDays size={16} aria-hidden="true"/>{deadline===deadlineFact?.value?'Échéance confirmée':'Échéance'} <strong>{deadlineText}</strong></span>}
      {proposedDeadline&&<a className="project-proposed-date" href={`#/review/${encodeURIComponent(proposedDeadline.id)}`}><CalendarDays size={16} aria-hidden="true"/>Échéance proposée <strong>{situationValue(proposedDeadline)}</strong></a>}
      {delivery&&<span><CalendarDays size={16} aria-hidden="true"/>Livraison <strong>{situationValue(delivery)}</strong></span>}
      {companyText&&<span>{companyText}</span>}
    </div>
    <div className="project-tab-strip"><div className="detail-tabs" role="tablist" aria-label={"Contenu du "+subject}>{tabs.map(tabId=>({id:tabId,...labels[tabId]})).map(tab=><Button key={tab.id} role="tab" id={`project-tab-${tab.id}`} aria-controls="project-tab-content" aria-selected={currentTab===tab.id} tabIndex={currentTab===tab.id?0:-1} onKeyDown={event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      const tabs=Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')||[]);
      if(!tabs.length)return;
      event.preventDefault();
      const index=tabs.indexOf(event.currentTarget);
      const target=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
      const button=tabs[target];
      if(button)void changeTab(button.id.replace('project-tab-','') as Tab).then(changed=>{if(changed)button.focus();});
    }} variant="ghost" className={currentTab===tab.id?'active':''} onClick={()=>void changeTab(tab.id as Tab)}><tab.icon/>{tab.name}{tab.id==='actions'&&nativeReady&&nativeRows.length>0&&<span>{nativeRows.length}</span>}{tab.id==='documents'&&documents.length>0&&<span>{documents.length}</span>}</Button>)}</div><Button variant="outline" size="sm" className="assistant-button" aria-label={"Assistant du "+subject} onClick={()=>openAssistant(projectId)}><MessagesSquare size={15}/>Assistant</Button></div>
    {(error||partialError||navigationError)&&<div className="source-callout" role="alert"><p>{navigationError||error||partialError}</p>{!navigationError&&<Button variant="link" size="sm" onClick={()=>void reload()}>Recharger le dossier</Button>}</div>}
    <div id="project-tab-content" role="tabpanel" aria-labelledby={`project-tab-${currentTab}`}>
      {currentTab==='social'&&<Suspense fallback={<p role="status">Chargement du module Enfance & Social…</p>}><SocialAidPanel projectId={projectId}/></Suspense>}
      {currentTab==='urbanisme'&&<Suspense fallback={<p role="status">Chargement du module Urbanisme & Ports…</p>}><UrbanismePortsPanel projectId={projectId}/></Suspense>}
      {currentTab==='culture'&&<Suspense fallback={<p role="status">Chargement des réservations et du budget…</p>}><CulturePanel projectId={projectId} canWrite={canWrite}/></Suspense>}
      {currentTab==='planning'&&<Planning project={project} onSource={openSource} onChanged={onChanged}/>}
      {currentTab==='terrain'&&<Suspense fallback={<p role="status">Chargement du suivi terrain…</p>}><Terrain projectId={projectId}/></Suspense>}
      {currentTab==='documents'&&<DocumentsPanel key={project.id} project={project} documents={documents}
        reviewDocumentId={view.reviewDocument} onDismissReview={dismissReviewDocument} onSource={openSource} onMail={openMail}/>}
      {currentTab==='mail'&&<Mail key={`${projectId}:${view.mail||''}`} projectId={projectId} {...(view.mail?{initialId:view.mail}:{})}/>}
      {currentTab==='actions'&&<Actions key={projectId} projectId={projectId} canEditProject={canWrite} showPlanning={tabs.includes('planning')}/>}
      {currentTab==='notes'&&<div className="detail-columns"><div className="detail-body">
        <section className="summary-section">
          <div className="section-heading"><h2>Situation actuelle</h2>{canWrite&&<Button variant="ghost" size="sm" onClick={()=>{setSummaryId(null);setSummariesOpen(true);}}><FileText size={15}/>Préparer un récapitulatif</Button>}</div>
          {currentSummary&&<p className="summary-text">{currentSummary.content}</p>}
          {!currentSummary&&project.description&&<p className="summary-text">{project.description}</p>}
          {!currentSummary&&!project.description&&!workbookSource&&!confirmed.length&&<p>Aucun fait confirmé pour ce chantier.</p>}
          {tabs.includes('culture')&&<Button variant="outline" size="sm" className="project-culture-link" onClick={()=>void openCulture()}>Voir les réservations et le budget<ArrowRight size={14} aria-hidden="true"/></Button>}
          {visibleFacts.length>0&&<dl className="project-situation-facts">{visibleFacts.map(item=><div key={item.id}><dt>{item.label}</dt><dd>{situationValue(item)}{item.source_id&&<Button variant="link" size="sm" onClick={()=>openSource(item.source_id)}>Source · {item.label}</Button>}</dd></div>)}</dl>}
          {currentSummary&&<div className="source-chips">{[...new Set(currentSummary.citations.map(item=>item.source_id))].filter(id=>id&&!visibleFactSources.has(id)).map(id=><Button key={id} variant="outline" size="sm" onClick={()=>openSource(id)}><FileText size={14}/>{project.sources.find(item=>item.id===id)?.subject||'Source du récapitulatif'}</Button>)}</div>}
          {workbookSource&&<WorkbookProjectContext project={project} source={workbookSource}/>}
          {latest&&<Button variant="link" size="sm" onClick={()=>{setSummaryId(latest.id);setSummariesOpen(true);}}><History size={15}/>Historique des récapitulatifs ({summaries.length})</Button>}
        </section>
        <section className="project-next-action">
          <div className="section-heading"><h2>Prochaine action</h2>{next?<Button variant="outline" size="sm" asChild><a href={actionHref(projectId,next.id)}>Ouvrir l’action<ArrowRight size={14}/></a></Button>:nativeReady&&canWrite&&<Button variant="outline" size="sm" onClick={()=>void changeTab('actions')}>Voir les actions<ArrowRight size={14}/></Button>}</div>
          {next?<><h3>{next.title}</h3><p className="muted-label">{next.owner||'Responsable à attribuer'} · {formatDate(next.due,'Échéance non fixée')}</p>{next.source&&<Button variant="link" size="sm" onClick={()=>openSource(next.source!)}>Voir la source de l’action</Button>}</>:<p role={nativeReady?undefined:'status'}>{actionsError?'Le suivi des actions n’a pas pu être chargé.':nativeReady?'Aucune action en attente.':'Chargement des actions…'}</p>}
        </section>
        <ProposalPanel project={project} reviews={reviews} api={backend} canWrite={canWrite} onChanged={onChanged} onSource={openSource}/>
        <section id="project-properties-section" className="project-properties-section"><div className="section-heading"><div><h2>Informations du dossier</h2><p className="muted-label">Demande, coûts, coordonnées et observations.</p></div><Button variant="outline" size="sm" aria-expanded={propertiesOpen} aria-controls="project-properties-form" onClick={()=>void toggleProperties()}><SlidersHorizontal size={14}/>{propertiesOpen?'Masquer les propriétés':'Afficher les propriétés'}</Button></div>{propertiesOpen&&<div id="project-properties-form" tabIndex={-1}><Suspense fallback={<p role="status">Chargement des propriétés…</p>}><ProjectProperties key={projectId} projectId={projectId} onChanged={onChanged} onSource={openSource} onDocuments={()=>void changeTab('documents')}/></Suspense></div>}</section>
        <section className="notes-section"><div className="section-heading"><h2>{isWorks?'Notes de chantier':'Notes du dossier'}</h2><Button variant="ghost" size="sm" onClick={()=>void toggleNotes()}><FileText/>{editing?"Fermer les notes":canWrite?"Modifier les notes":"Ouvrir les notes"}</Button></div>{editing?<Suspense fallback={<p role="status">Ouverture des notes…</p>}><BlockEditor api={backend} project={project} view="page" canWrite={canWrite} onSaved={onNativeSaved}/></Suspense>:<div className="note-preview">{notesPreview.status==='loading'&&<p className="muted-label" role="status">Chargement de l’aperçu des notes…</p>}{notesPreview.status==='unavailable'&&<p className="muted-label" role="status">L’aperçu natif est indisponible. Le texte enregistré reste affiché ; ouvrez les notes pour consulter la page complète.</p>}{previewNotes.length?previewNotes.map((note:any)=><p key={note.id} className="whitespace-pre-wrap">{note.actionsOnly?'Les actions de cette page se consultent dans l’onglet Actions.':note.content.length>700?note.content.slice(0,700)+"…":note.content}</p>):notesPreview.status==='ready'?<p>Aucune note de chantier enregistrée.</p>:null}</div>}</section>
        <HistoryPanel project={project} onSource={openSource}/>
      </div><aside className="detail-aside"><section className="aside-section"><span className="eyebrow">DOCUMENTS DU DOSSIER</span>{catalogue.slice(0,4).map((item,index)=>{const document=item.document;const raw=documentReviewRows.find(value=>objectOf(value)['document_id']===document.id);const state=raw?verifiedDocumentReview(raw,project,document):null;return <Button key={document.id||`${document.source_id}-${index}`} variant="ghost" className="aside-document" onClick={()=>void changeTab('documents')}><FileText/><span><strong>{item.verified&&item.version?`Devis · Version ${item.version}`:document.filename}</strong><small>{[state?.statusLabel,formatCatalogAmount(item.amount)].filter(Boolean).join(' · ')||(document.available?'Original conservé':'Original indisponible')}</small></span><ChevronRight size={14}/></Button>;})}{!documents.length&&<p>Aucune pièce jointe rattachée.</p>}</section></aside></div>}
    </div>
    <SummaryDialog open={summariesOpen} project={project} api={backend} canWrite={canWrite} initialId={summaryId} onClose={()=>setSummariesOpen(false)} onChanged={onChanged} onSource={openSource}/>
    <SourcePreview api={api} sourceId={source?.id||null} onClose={()=>setSource(null)} returnFocus={source?.focus||null}/>
  </main>;
}
