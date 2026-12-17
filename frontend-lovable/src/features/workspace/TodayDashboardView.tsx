import {useEffect,useState} from 'react';
import {ArrowRight,CalendarDays,ChartGantt,CheckCircle2,ClipboardCheck,Coins,FileText,HardHat,Landmark,ListChecks,MapPin} from 'lucide-react';
import {useWorkspace} from './context';
import {formatDate,type Project} from './model';
import {dayFromGanttDate,validDay,type CalendarEvent} from './planning-model.mjs';
import {municipalScenarioDay,usesMunicipalExamples,workspaceDisplayName} from './workspace-presentation.mjs';
import {getCommissionConfig} from './commissionConfig';
import {demoPeople} from './DemoPersonSelect';
import {useOrganizationModules} from './organization-modules-context';
import {useValidationDossiers} from '../workflow/validation/validationStore';
import {workflowPresentation} from '../workflow/workflow-presentation.mjs';
import {SUBVENTIONS_RADAR} from './subventionsCatalog';
import './today-dashboard.css';

const dateFormat=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const ongoing=(project:Project)=>project.status!=='Terminé'&&project.status!=='Annulé';
const dossierHref=(project:Project,view?:string)=>`#/chantiers/${encodeURIComponent(project.id)}${view?'?view='+view:''}`;

export function TodayDashboardView(){
 const {api,session,bootstrap,state,activeCommissionId,activeCommission}=useWorkspace();
 const {hasModule}=useOrganizationModules();
 const {dossiers}=useValidationDossiers();
 const canSimulate=workflowPresentation(session,bootstrap?.access)==='simulation';
 const pendingWorkflows=dossiers.filter(item=>item.status==='pending');
 const profile=getCommissionConfig(activeCommissionId);
 const person=demoPeople(session,bootstrap).find(item=>item.id===activeCommissionId);
 const name=workspaceDisplayName(session,person?.name||profile.greetingName,state.members).split(/\s+/)[0];
 const role=person?.title||activeCommission?.name||(usesMunicipalExamples(session)?profile.poleSublabel:'');
 const isWorks=profile.hasChantiers&&hasModule('travaux_terrain');
 const allProjects=isWorks?'#/chantiers':'#/dossiers?view=projects';
 const projectLabel=isWorks?'chantiers':'dossiers';
 const ProjectIcon=isWorks?HardHat:FileText;
 const scenarioDay=municipalScenarioDay(session);
 const referenceDate=scenarioDay?new Date(scenarioDay+'T12:00:00'):new Date();
 const today=dayFromGanttDate(referenceDate);
 const [appointments,setAppointments]=useState<CalendarEvent[]>([]);
 useEffect(()=>{
  if(!isWorks)return;
  let current=true;
  const lastDay=new Date(today+'T12:00:00Z');lastDay.setUTCDate(lastDay.getUTCDate()+60);
  void api.calendarEvents({start:today,end:lastDay.toISOString().slice(0,10)}).then((result:{items?:CalendarEvent[]})=>{
   if(current)setAppointments(Array.isArray(result.items)?result.items:[]);
  }).catch(()=>{if(current)setAppointments([]);});
  return()=>{current=false;};
 },[api,isWorks,today]);
 const projectById=new Map(state.projects.map(project=>[project.id,project]));
 const current=state.projects.filter(ongoing);
 const toReview=state.projects.filter(project=>project.pendingCount>0);
 const pending=toReview.reduce((total,project)=>total+project.pendingCount,0);
 const focus=[...current].sort((a,b)=>Number(b.pendingCount>0)-Number(a.pendingCount>0)||Number(b.status==='En cours')-Number(a.status==='En cours')||b.updatedAt.localeCompare(a.updatedAt)).slice(0,5);
 const milestones=current.flatMap(project=>{
  const dates=[
   {date:project.deadline,label:'Échéance du dossier'},
   {date:project.delivery,label:'Livraison'},
  ];
  return dates.filter((item,index)=>validDay(item.date)&&dates.findIndex(date=>date.date===item.date)===index)
   .map(({date,label})=>({key:project.id+label,date:date!,title:project.title,detail:label,href:dossierHref(project)}));
 });
 const actions=state.actions.flatMap(action=>{
  const project=projectById.get(action.projectId);
  return project&&ongoing(project)&&action.status!=='Terminé'&&validDay(action.due)
   ?[{key:action.id,date:action.due,title:action.title,detail:[project.title,action.owner].filter(Boolean).join(' · '),href:dossierHref(project,'table')}]:[];
 });
 const upcoming=[...actions,...milestones].filter(item=>item.date>=today).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);
 const visit=isWorks?appointments.filter(item=>item.status!=='cancelled'&&item.start?.slice(0,10)>=today&&projectById.has(item.project_id)).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))[0]:undefined;
 const visitHour=visit&&!visit.all_day&&Number.isFinite(Date.parse(visit.start))?new Intl.DateTimeFormat('fr-FR',{hour:'numeric',minute:'2-digit',timeZone:'Europe/Paris'}).format(new Date(visit.start)):'';

 return <main className="content today-dashboard">
  <header className="today-heading">
   <div>
    <h1>{isWorks?'Accueil Travaux':name?'Bonjour '+name:'Accueil'}</h1>
    <p>{isWorks&&name&&<>{name}<span aria-hidden="true"> · </span></>}{role&&<>{role}<span aria-hidden="true"> · </span></>}{scenarioDay&&'Scénario du '}<time dateTime={today}>{dateFormat.format(referenceDate)}</time></p>
   </div>
   <div className="today-primary-links">
    <a className="today-main-link" href={allProjects}><ProjectIcon size={18} aria-hidden="true"/>Voir les {projectLabel}</a>
    <a className="today-outline-link" href={isWorks?'#/planning?view=gantt':'#/agenda'}>{isWorks?<ChartGantt size={18} aria-hidden="true"/>:<CalendarDays size={18} aria-hidden="true"/>}{isWorks?'Ouvrir le Gantt':'Ouvrir l’agenda'}</a>
   </div>
  </header>

  <nav className="today-tools" aria-label="Accès rapides">
   <a href="#/actions"><ListChecks size={17} aria-hidden="true"/>Actions</a>
   {isWorks&&<>
    <a href="#/terrain"><MapPin size={17} aria-hidden="true"/>Suivi terrain</a>
    <a href="#/agenda"><CalendarDays size={17} aria-hidden="true"/>Agenda</a>
   </>}
   <a href="#/review"><ClipboardCheck size={17} aria-hidden="true"/>À vérifier{pending>0&&<span className="today-count">{pending}</span>}</a>
   {!isWorks&&activeCommissionId==='commission-1'&&hasModule('finances_m57')&&<a href="#/dossiers?view=arbitration">Arbitrages financiers</a>}
   {!isWorks&&activeCommissionId==='commission-2'&&hasModule('enfance_ccas')&&<a href="#/dossiers?view=campaigns">Campagnes scolaires</a>}
  </nav>

  {pending>0&&<a className="today-attention" href={toReview.length===1?'#/review?project='+encodeURIComponent(toReview[0].id):'#/review'}>
   <ClipboardCheck size={19} aria-hidden="true"/>
   <span><strong>{pending} {pending===1?'information à vérifier':'informations à vérifier'}</strong><small>{toReview.length===1?toReview[0].title:`${toReview.length} dossiers concernés`}</small></span>
   <ArrowRight size={17} aria-hidden="true"/>
  </a>}

  <section className="today-kpi-grid" aria-label="Indicateurs de pilotage municipal">
   <a className="today-kpi-card" href="#/workflows">
    <span className="today-kpi-head">
     <span>Circuits à valider</span>
     <CheckCircle2 size={16} aria-hidden="true"/>
    </span>
    <strong className="today-kpi-value">{pendingWorkflows.length}</strong>
    <small>{canSimulate?'Parapheur prêt en recette':'Suivi des actes et visas'}</small>
   </a>
   <a className="today-kpi-card" href={allProjects}>
    <span className="today-kpi-head">
     <span>Dossiers actifs</span>
     <ProjectIcon size={16} aria-hidden="true"/>
    </span>
    <strong className="today-kpi-value">{current.length}</strong>
    <small>{pending>0?`${pending} point(s) à vérifier`:'Tous les dossiers à jour'}</small>
   </a>
   <a className="today-kpi-card" href="#/seances">
    <span className="today-kpi-head">
     <span>Séances du Conseil</span>
     <Landmark size={16} aria-hidden="true"/>
    </span>
    <strong className="today-kpi-value">CGCT</strong>
    <small>Quorum, délais francs & PV L.2121-15</small>
   </a>
   <a className="today-kpi-card" href="#/assistant?tab=subventions">
    <span className="today-kpi-head">
     <span>Radar Subventions</span>
     <Coins size={16} aria-hidden="true"/>
    </span>
    <strong className="today-kpi-value">{SUBVENTIONS_RADAR.length}</strong>
    <small>DETR · DSIL · Fonds Vert · Territoires d’IA · FEDER</small>
   </a>
  </section>

  <div className="today-columns">
   <section className="today-projects" aria-labelledby="today-project-title">
    <header className="today-section-heading">
     <h2 id="today-project-title">{isWorks?'Chantiers à suivre':'Dossiers à suivre'}</h2>
     <span>{current.length} en suivi</span>
    </header>
    {focus.length===0?<p className="today-empty">Aucun {isWorks?'chantier':'dossier'} ouvert. Retrouvez les éléments clôturés dans la liste complète.</p>:
     <ul className="today-list">{focus.map(project=><li key={project.id}>
      <a href={dossierHref(project)} className="today-project-link">
       <ProjectIcon size={18} aria-hidden="true"/>
       <span className="today-row-text"><strong>{project.title}</strong><small>{[project.ref,project.location||project.owner].filter(Boolean).join(' · ')}</small></span>
       {project.status&&<span className="today-project-status" data-state={project.status}>{project.status}</span>}
       <ArrowRight size={16} aria-hidden="true"/>
      </a>
     </li>)}</ul>}
    <a className="today-section-link" href={allProjects}>Tous les {projectLabel}<ArrowRight size={15} aria-hidden="true"/></a>
   </section>
   <section className="today-deadlines" aria-labelledby="today-deadline-title">
    <header className="today-section-heading"><h2 id="today-deadline-title">Prochaines échéances</h2></header>
    {upcoming.length===0?<p className="today-empty">Aucune échéance à venir dans vos {projectLabel}.</p>:
     <ol className="today-list">{upcoming.map(item=><li key={item.key}>
      <a className="today-deadline-link" href={item.href}>
       <time dateTime={item.date}>{formatDate(item.date,'',item.date.slice(0,4)!==today.slice(0,4))}</time>
       <span className="today-row-text"><strong>{item.title}</strong><small>{item.detail}</small></span>
       <ArrowRight size={16} aria-hidden="true"/>
      </a>
     </li>)}</ol>}
    {!isWorks&&<a href="#/agenda" className="today-section-link">Agenda communal<ArrowRight size={15} aria-hidden="true"/></a>}
    {visit&&<div className="today-next-visit">
     <CalendarDays size={18} aria-hidden="true"/>
     <div><h3>Prochain rendez-vous de chantier</h3><a href={'#/agenda?event='+encodeURIComponent(visit.id)}>{visit.title}</a><p>{formatDate(visit.start)}{visitHour?` à ${visitHour}`:''} · {projectById.get(visit.project_id)?.title}</p></div>
    </div>}
   </section>
  </div>
 </main>;
}
