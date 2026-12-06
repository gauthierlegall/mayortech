import {useEffect,useMemo,useState,useRef} from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import frLocale from '@fullcalendar/core/locales/fr';
import {CalendarDays,ChartGantt,Download,Link2,Plug,RefreshCw,Upload} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {useOrganizationModules} from './organization-modules-context';
import {OutlookLink} from './OutlookLink';
import {dayFromGanttDate,validDay} from './planning-model.mjs';
import {demoAgendaDate} from './agenda-period.mjs';
import {municipalScenarioDay} from './workspace-presentation.mjs';
import './agenda.css';

interface Appointment {id:string;title:string;start:string;end:string;all_day:boolean;timezone:string;calendar_id:string;calendar_name:string;project_id:string|null;source_kind:string;description:string;status:string;revision:number}
interface Collection {id:string;name:string;source_kind:string}
const requestedEvent=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('event')||'';
const requestedProject=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('project')||'';
const requestedDate=()=>{const date=new URLSearchParams(location.hash.split('?')[1]||'').get('date');return validDay(date)?date:undefined;};
const initialView=()=>matchMedia('(max-width:640px)').matches?'listMonth':'dayGridMonth';
export function Agenda({ hideHeading = false }: { hideHeading?: boolean } = {}){
 const calendarView=useRef<FullCalendar>(null);const [requested,setRequested]=useState(requestedEvent);
 const [appointmentError,setAppointmentError]=useState(''),[appointmentRetry,setAppointmentRetry]=useState(0);
 const {api,state,session,bootstrap,activeCommissionId}=useWorkspace();const [items,setItems]=useState<Appointment[]>([]),[collections,setCollections]=useState<Collection[]>([]),[range,setWindow]=useState<{start:string;end:string}|null>(null),[project,setProject]=useState(''),[calendar,setCalendar]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0),[selected,setSelected]=useState<Appointment|null>(null),[busy,setBusy]=useState(false),[importOpen,setImportOpen]=useState(false),[warnings,setWarnings]=useState<string[]>([]),[feedback,setFeedback]=useState('');
 const {hasModule}=useOrganizationModules();
 const permittedProjects=useMemo(()=>new Set(state.projects.map(item=>item.id)),[state.projects]);
 const defaultAgenda=activeCommissionId==='all'||activeCommissionId==='elu-maire';
 const hasDemoAppointments=session?.public_demo===true&&session?.actor?.tenant_id==='public-demo-mandat-ia';
 const scenarioDay=municipalScenarioDay(session);
 const showPlanning=hasModule('travaux_terrain')&&(defaultAgenda||activeCommissionId==='commission-3');
 const dossierLabel=activeCommissionId==='commission-3'?'chantier':'dossier';
 const projectById=useMemo(()=>new Map(state.projects.map(item=>[item.id,item.title])),[state.projects]);
 const inScope=(item:Appointment)=>item.project_id?permittedProjects.has(item.project_id):session?.public_demo!==true||defaultAgenda;
 const canWrite=bootstrap?.permissions?.workspace?.write===true&&session?.public_demo!==true,canImport=bootstrap?.permissions?.organization?.write===true&&!session?.public_demo;
 const openingPeriod=useRef(new Set<string>());
 useEffect(()=>{
  const view=calendarView.current?.getApi();
  if(!view||!hasDemoAppointments||openingPeriod.current.has(activeCommissionId)||requestedDate()||requestedEvent())return;
  const initialDate=view.getDate().getTime();
  let active=true;
  void api.calendarEvents({examples:'true'}).then(({items}: {items?:Appointment[]})=>{
   if(!active)return;
   openingPeriod.current.add(activeCommissionId);
   if(view.getDate().getTime()!==initialDate)return;
   const filter=requestedProject();
   const projectIds=filter?new Set([...permittedProjects].filter(id=>id===filter)):permittedProjects;
   const target=demoAgendaDate(items??[],{today:scenarioDay??dayFromGanttDate(new Date()),projectIds,includeUnassigned:defaultAgenda&&!filter});
   if(target)view.gotoDate(target);
  }).catch(()=>{/* The current period remains available if the example search fails. */});
  return()=>{active=false;};
 },[api,hasDemoAppointments,activeCommissionId,defaultAgenda,permittedProjects,scenarioDay]);
 useEffect(()=>{let active=true;api.calendars().then((data:any)=>{if(active)setCollections(data.items||[]);}).catch((cause:unknown)=>{if(active)setError(cause instanceof Error?cause.message:'Les agendas ne peuvent pas être chargés.');});return()=>{active=false;};},[api,retry]);
 useEffect(()=>{if(!range)return;let active=true;setLoading(true);setError('');api.calendarEvents({...range,...(project?{project_id:project}:{})}).then((data:any)=>{if(active){setItems(data.items||[]);setWarnings(data.warnings||[]);}}).catch((cause:unknown)=>{if(active)setError(cause instanceof Error?cause.message:'Les rendez-vous ne peuvent pas être chargés.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[api,range?.start,range?.end,project,retry]);
 useEffect(()=>{
  const changed=()=>{
   setRequested(requestedEvent());
   const filter=requestedProject();
   if(filter&&permittedProjects.has(filter))setProject(filter);
   const date=requestedDate();
   if(date&&!requestedEvent())calendarView.current?.getApi().gotoDate(date);
  };
  changed();window.addEventListener('hashchange',changed);
  return()=>window.removeEventListener('hashchange',changed);
 },[permittedProjects]);
 useEffect(()=>{
  setAppointmentError('');
  if(!requested)return;
  let active=true;
  api.calendarEvent(requested).then((event:Appointment)=>{
   if(!active)return;
   if(!inScope(event)){setAppointmentError('Ce rendez-vous n’est pas disponible dans cet espace.');return;}
   setProject('');
   setCalendar('');
   calendarView.current?.getApi().gotoDate(event.start);
   setSelected(event);
  }).catch((failure:unknown)=>{
   if(active)setAppointmentError(failure instanceof Error?failure.message:'Ce rendez-vous n’est plus disponible.');
  });
  return()=>{active=false;};
 },[api,requested,appointmentRetry,permittedProjects,defaultAgenda,session?.public_demo]);
 const events=useMemo(()=>items.filter(item=>inScope(item)&&(!calendar||item.calendar_id===calendar)).map(item=>({id:item.id,title:item.title,start:item.start,end:item.end,allDay:item.all_day,classNames:[item.project_id?'calendar-linked':'calendar-unassigned'],extendedProps:{appointment:item}})),[items,calendar,permittedProjects,defaultAgenda,session?.public_demo]);
 return <main className="content agenda-page">
  {!hideHeading && (
    <div className="page-heading mb-4">
      <div>
        <h1 className="font-serif text-2xl sm:text-[28px] font-normal tracking-tight text-[#171614]">Agenda</h1>
        <p className="text-xs text-[#706B62] mt-0.5">Les rendez-vous de vos calendriers, reliés aux chantiers.</p>
      </div>
      <div className="agenda-heading-actions flex flex-wrap items-center gap-2">
        {showPlanning&&<Button asChild variant="default"><a href="#/planning?view=gantt"><ChartGantt size={16} aria-hidden="true"/>Planning des chantiers</a></Button>}
        <OutlookLink calendar variant="outline"/>
        {!session?.public_demo&&<Button variant="outline" asChild className="border-[#DDD7CB] hover:bg-[#ECE7DC] text-[#171614] text-xs h-8"><a href="#/connexions"><Plug size={14} className="mr-1.5"/>Paramètres des agendas</a></Button>}
        {canImport&&<Button variant="default" className="bg-[#171614] text-[#FCFBF8] hover:bg-[#2B2925] text-xs h-8" onClick={()=>setImportOpen(true)}><Upload size={14} className="mr-1.5"/>Importer un .ics</Button>}
      </div>
    </div>
  )}
  <section className="agenda-toolbar agenda-filters" aria-label="Filtres et export de l’agenda">
    <label className="flex items-center gap-1.5 shrink-0">
      <span className="font-medium text-[#706B62]">Agenda :</span>
      <select
        value={calendar}
        onChange={event => setCalendar(event.target.value)}
        className="h-7 text-xs bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 text-[#171614] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <option value="">Tous les agendas</option>
        {collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <label className="flex items-center gap-1.5 shrink-0">
      <span className="font-medium text-[#706B62]">{dossierLabel==='chantier'?'Chantier':'Dossier'}</span>
      <select
        value={project}
        onChange={event => setProject(event.target.value)}
        className="h-7 text-xs bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] px-2 text-[#171614] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <option value="">Tous les {dossierLabel==='chantier'?'chantiers':'dossiers'}</option>
        {state.projects.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
      </select>
    </label>
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7 text-[#706B62] hover:text-[#171614] shrink-0"
      aria-label="Actualiser les rendez-vous"
      disabled={loading}
      onClick={() => setRetry(value => value + 1)}
    >
      <RefreshCw size={14} />
    </Button>
    {(project||calendar)&&<Button variant="ghost" size="sm" onClick={()=>{setProject('');setCalendar('');}}>Effacer les filtres</Button>}
    <Button variant="outline" size="sm" asChild className="agenda-export">
      <a href={api.calendarExportUrl(project)+(range?(project?'&':'?')+new URLSearchParams(range):'')} download
       title={calendar?'L’export comprend les événements de tous les agendas autorisés pour la période et le dossier affichés.':'Exporter les événements autorisés de la période affichée au format .ics.'}>
        <Download size={14} className="mr-1" />
        {calendar?'Exporter tous les agendas (.ics)':'Exporter la période (.ics)'}
      </a>
    </Button>
    {hideHeading && canImport && (
      <Button variant="ghost" size="sm" onClick={() => setImportOpen(true)} className="h-7 text-xs text-[#706B62] hover:text-[#171614] shrink-0">
        <Upload size={14} className="mr-1" />
        Importer .ics
      </Button>
    )}
    <span className="agenda-timezone">
      Heure locale · {Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_',' ')}
    </span>
  </section>
 {appointmentError&&<p role="alert" className="form-error">{appointmentError} <Button variant="link" onClick={()=>setAppointmentRetry(value=>value+1)}>Réessayer d’ouvrir le rendez-vous</Button></p>}
 {error&&<p role="alert" className="form-error">{error} <Button variant="link" onClick={()=>setRetry(value=>value+1)}>Réessayer</Button></p>}{feedback&&<p role="status" className="settings-note">{feedback}</p>}{warnings.length>0&&<details className="agenda-warnings"><summary>Points à vérifier ({warnings.length})</summary>{warnings.map((warning,index)=><p key={index}>{warning}</p>)}</details>}
 {!loading&&!collections.length&&<div className="agenda-empty"><CalendarDays size={26}/><div><h2>Aucun agenda importé</h2><p>{session?.public_demo?'Le calendrier Outlook s’ouvre dans un nouvel onglet.':'Ouvrez Outlook pour vos rendez-vous usuels. Vous pouvez ajouter un calendrier .ics si vous disposez des droits requis.'}</p></div></div>}
 <div className="agenda-calendar" aria-label="Calendrier des rendez-vous" aria-busy={loading}><FullCalendar ref={calendarView} plugins={[dayGridPlugin,timeGridPlugin,listPlugin]} locale={frLocale} initialView={initialView()} initialDate={requestedDate()??scenarioDay} now={scenarioDay} headerToolbar={{left:'prev,next today',center:'title',right:'dayGridMonth,timeGridWeek,listMonth'}} buttonIcons={false} buttonText={{prev:'Précédent',next:'Suivant',today:scenarioDay?'Début du scénario':'Aujourd’hui',month:'Mois',week:'Semaine',list:'Liste'}} height="auto" fixedWeekCount={false} nowIndicator={!scenarioDay} dayMaxEvents={3} editable={false} eventInteractive events={events} eventDidMount={({el,event})=>{
    const appointment=event.extendedProps.appointment as Appointment;
    const dossier=projectById.get(appointment.project_id||'');
    const label=dossier?`${event.title} — ${dossier}`:event.title;
    el.title=label;el.setAttribute('aria-label',label);
  }} eventContent={({event,timeText,view})=>{
    const appointment=event.extendedProps.appointment as Appointment;
    const dossier=projectById.get(appointment.project_id||'');
    return <span className="agenda-event-label">{timeText&&<time>{timeText}</time>}<strong>{event.title}</strong>{dossier&&view.type!=='dayGridMonth'&&<small>{dossier}</small>}</span>;
  }} eventTimeFormat={{hour:'2-digit',minute:'2-digit',hour12:false}} datesSet={range=>setWindow(previous=>previous?.start===range.startStr&&previous.end===range.endStr?previous:{start:range.startStr,end:range.endStr})} eventClick={event=>{setError('');setFeedback('');setSelected(event.event.extendedProps.appointment as Appointment);}} noEventsContent="Aucun rendez-vous sur cette période"/></div>
 <p className="agenda-footnote">Les événements sont lus depuis les agendas choisis. Rattacher un rendez-vous à un chantier ne modifie pas son calendrier d’origine.</p>
 <Dialog open={Boolean(selected&&inScope(selected))} onOpenChange={open=>{if(!busy&&!open)setSelected(null);}}><DialogContent><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>{selected?.calendar_name}</DialogDescription>{selected&&<><dl className="appointment-details"><div><dt>Date</dt><dd>{selected.all_day?new Date(selected.start+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}):new Date(selected.start).toLocaleString('fr-FR',{timeZone:selected.timezone})}{selected.all_day?' · Journée entière':` · ${selected.timezone}`}</dd></div><div><dt>État</dt><dd>{selected.status==='tentative'?'Provisoire':selected.status==='cancelled'?'Annulé':'Rendez-vous du calendrier'}</dd></div></dl>{selected.description&&<p className="appointment-description">{selected.description}</p>}<form className="form-stack" onSubmit={async event=>{event.preventDefault();setBusy(true);setError('');try{const data=new FormData(event.currentTarget),saved=await api.assignCalendarEvent(selected.id,{project_id:String(data.get('project')||'')||null,expected_revision:selected.revision}) as Appointment;setSelected(saved);setRetry(value=>value+1);setFeedback('Rattachement enregistré. Le calendrier d’origine reste inchangé.');}catch(failure){setError(failure instanceof Error?failure.message:'Le rattachement n’a pas été enregistré.');}finally{setBusy(false);}}}><label>Chantier associé<select name="project" defaultValue={selected.project_id||''} disabled={!canWrite||busy}><option value="">Sans chantier</option>{state.projects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>{canWrite&&<Button disabled={busy} type="submit" className="bg-[#171614] text-[#FCFBF8] hover:bg-[#2B2925]"><Link2 size={15}/>{busy?'Enregistrement…':'Enregistrer le rattachement'}</Button>}{selected.project_id&&<Button variant="outline" asChild><a href={`#/chantiers/${encodeURIComponent(selected.project_id)}${activeCommissionId==='commission-3'?'?view=planning':''}`}>{activeCommissionId==='commission-3'?'Ouvrir le planning du chantier':'Ouvrir le dossier associé'}</a></Button>}{feedback&&<p role="status" className="settings-note">{feedback}</p>}{error&&<p role="alert" className="form-error">{error}</p>}</form></>}</DialogContent></Dialog>
 <Dialog open={importOpen} onOpenChange={open=>{if(!busy)setImportOpen(open);}}><DialogContent><DialogTitle>Importer un calendrier</DialogTitle><DialogDescription>Les rendez-vous seront ajoutés à l’espace partagé. Aucun compte externe n’est connecté par cet import.</DialogDescription><form className="form-stack" onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget),file=data.get('file');if(!(file instanceof File))return;if(file.size>1000000){setError('Choisissez un fichier .ics de moins de 1 Mo.');return;}setBusy(true);setError('');try{await api.importCalendar({name:String(data.get('name')),content:await file.text(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});setImportOpen(false);setRetry(value=>value+1);setFeedback('Calendrier importé. Retrouvez ses rendez-vous sur leur période.');}catch(failure){setError(failure instanceof Error?failure.message:'Le fichier n’a pas pu être importé.');}finally{setBusy(false);}}}><label>Nom de l’agenda<input name="name" required maxLength={200} defaultValue="Agenda du service"/></label><label>Fichier .ics<input type="file" name="file" accept=".ics,text/calendar" required/></label>{error&&<p className="form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy} className="bg-[#171614] text-[#FCFBF8] hover:bg-[#2B2925]">{busy?'Import…':'Importer les rendez-vous'}</Button></form></DialogContent></Dialog>
 </main>;
}
