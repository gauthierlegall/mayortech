import {useEffect,useState} from 'react';
import {ArrowLeft,ArrowRight,CalendarDays,Check,ChevronRight,ExternalLink,Mail,Plug,RefreshCw,ShieldCheck,Unplug} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {OutlookLink} from './OutlookLink';
import {sameMailFolders} from './mail-connection-model.mjs';
import './connections.css';

type Provider={id:string;label:string;available:boolean;reason:string;mail_only?:boolean};
type Choice={id:string;name:string};
type Connection={id:string;provider:string;label:string;status:string;revision:number;endpoint:string;username:string;mailbox:string;calendars:Choice[];mail_folders:Choice[];selected_calendar_ids:string[];selected_folder_ids:string[];last_sync_at:string|null};
type Hub={providers:Provider[];connections:Connection[];can_manage:boolean;public_demo:boolean;external_connections_enabled:boolean};
const states:Record<string,string>={not_tested:'À vérifier',verified:'Serveur vérifié',synced:'Synchronisée',disconnected:'Déconnectée',error:'À vérifier'};
const steps=[{id:'welcome',name:'Bienvenue'},{id:'email',name:'Messagerie'},{id:'calendars',name:'Agendas'},{id:'notifications',name:'Notifications'},{id:'finish',name:'Votre espace'}];
const introKey='travaux:onboarding:v1';
const describe=(failure:unknown)=>failure instanceof Error?failure.message:'Le service ne répond pas. Réessayez.';

export function ConnectionManager({section='all'}:{section?:'all'|'email'|'calendars'}){
 const [tab,setTab]=useState<'email'|'calendars'>(section==='calendars'?'calendars':'email');
 const {session}=useWorkspace();
 const preview=session?.public_demo===true;
 return <>
  {section==='all'&&<div className="mail-connection-tabs" role="group" aria-label="Type de connexion"><Button variant={tab==='email'?'secondary':'ghost'} aria-pressed={tab==='email'} onClick={()=>setTab('email')}><Mail size={16}/>Messagerie</Button><Button variant={tab==='calendars'?'secondary':'ghost'} aria-pressed={tab==='calendars'} onClick={()=>setTab('calendars')}><CalendarDays size={16}/>Agendas</Button></div>}
  {section==='email'||section==='all'&&tab==='email'
   ?<section className="connection-manager"><h2>Messagerie Outlook</h2><p>Outlook s’ouvre dans un nouvel onglet avec votre compte Microsoft. Mandat ne copie aucun courriel lors de cette ouverture.</p><OutlookLink/></section>
   :<><section className="connection-manager"><h2>Calendrier Outlook</h2><p>Ouvrez vos rendez-vous dans Outlook. L’ouverture ne déclenche pas de synchronisation.</p><OutlookLink calendar/></section>{!preview&&<CalendarConnectionManager/>}</>}
 </>;
}
function CalendarConnectionManager(){
 const {api}=useWorkspace();const [hub,setHub]=useState<Hub|null>(null),[provider,setProvider]=useState('exchange'),[error,setError]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setError('');api.integrations().then((value:any)=>{if(active)setHub(value as Hub);}).catch((cause:unknown)=>{if(active)setError(describe(cause));});return()=>{active=false;};},[api,retry]);
 async function run(callback:()=>Promise<unknown>,message:string){if(busy)return;setBusy(true);setError('');setFeedback('');try{await callback();setHub(await api.integrations() as Hub);setFeedback(message);}catch(failure){setError(describe(failure));}finally{setBusy(false);}}
 if(!hub)return <section className="connection-manager" aria-busy={!error}>{error?<div role="alert"><p>{error}</p><Button variant="outline" onClick={()=>setRetry(value=>value+1)}>Réessayer</Button></div>:<p role="status">Chargement des connexions…</p>}</section>;
 const providers=hub.providers.filter(item=>!item.mail_only&&!['google','microsoft365'].includes(item.id));const selected=providers.find(item=>item.id===provider)||providers[0];
 return <section className="connection-manager">
  {hub.public_demo&&<div className="connection-notice"><ShieldCheck size={19}/><div><strong>Vous explorez la démonstration</strong><p>Les comptes réels se raccordent dans un espace protégé. Aucun identifiant de messagerie n’est demandé ici.</p></div></div>}
  <h2>Autres agendas</h2>
  <div className="provider-list" role="group" aria-label="Choisir un fournisseur">{providers.map(item=><Button key={item.id} variant={selected?.id===item.id?'secondary':'outline'} aria-pressed={selected?.id===item.id} onClick={()=>{setProvider(item.id);setError('');}}>{item.id==='exchange'||item.id==='microsoft365'?<Mail size={16}/>:<CalendarDays size={16}/>}<span>{item.label}</span></Button>)}</div>
  {selected&&<div className="provider-detail"><h3>{selected.label}</h3>{selected.id==='ics'?<><p>Un fichier .ics permet d’importer des rendez-vous, sans accès à un compte externe.</p><Button variant="outline" asChild><a href="#/agenda">Ouvrir l’agenda<ArrowRight size={15}/></a></Button></>:!selected.available?<p>{selected.reason||'Ce fournisseur doit être configuré par l’administrateur de l’espace.'}</p>:<><p>Choisissez ensuite les agendas que vous souhaitez lire dans cet espace.</p><form className="connection-form" onSubmit={event=>{event.preventDefault();const form=event.currentTarget,data=new FormData(form);void run(async()=>{await api.createConnection({provider:selected.id,label:String(data.get('label')),endpoint:String(data.get('endpoint')),username:String(data.get('username')),mailbox:String(data.get('mailbox')||''),password:String(data.get('password'))});form.reset();},'Connexion enregistrée. Vérifiez le serveur pour choisir vos agendas.');}}>
   <label>Nom du compte<input name="label" placeholder="Compte du service travaux" maxLength={200} required disabled={busy}/></label><label>Adresse du serveur<input name="endpoint" type="url" placeholder={selected.id==='exchange'?'https://messagerie.exemple.fr/EWS/Exchange.asmx':'https://agenda.exemple.fr/remote.php/dav/'} maxLength={2000} required disabled={busy}/></label><label>Identifiant<input name="username" autoComplete="username" maxLength={320} required disabled={busy}/></label>{selected.id==='exchange'&&<label>Adresse de la boîte mail<input name="mailbox" type="email" maxLength={320} required disabled={busy}/></label>}<label>Mot de passe du compte<input name="password" type="password" autoComplete="new-password" maxLength={4000} required disabled={busy}/><small>Chiffré côté serveur, jamais renvoyé au navigateur.</small></label><Button type="submit" disabled={busy}><Plug size={15}/>{busy?'Enregistrement…':'Enregistrer la connexion'}</Button>
  </form></>}{!hub.external_connections_enabled&&!hub.public_demo&&!selected.available&&selected.id!=='ics'&&<p className="settings-note">Demandez à l’administrateur d’autoriser ce serveur et les sorties réseau avant le raccordement.</p>}</div>}
  {error&&<p className="form-error" role="alert">{error}</p>}{feedback&&<p className="connection-feedback" role="status">{feedback}</p>}
  <div className="saved-connections">{hub.connections.filter(connection=>!['google','microsoft365'].includes(connection.provider)).map(connection=><article key={connection.id} className="saved-connection"><header><div><h3>{connection.label}</h3><p>{connection.mailbox||connection.username}</p></div><span className="status-pill">{states[connection.status]||'À vérifier'}</span></header><p className="connection-endpoint">{connection.endpoint}</p><div className="connection-buttons">{hub.can_manage&&<><Button variant="outline" size="sm" disabled={busy||connection.status==='disconnected'} onClick={()=>void run(()=>api.probeConnection(connection.id,{expected_revision:connection.revision}),'Serveur vérifié. Choisissez les agendas à synchroniser.')}><RefreshCw size={15}/>Vérifier le serveur</Button><Button variant="ghost" size="sm" disabled={busy||connection.status==='disconnected'} onClick={()=>void run(()=>api.disconnectConnection(connection.id,{expected_revision:connection.revision}),'Connexion déconnectée. Les éléments déjà importés restent conservés.')}><Unplug size={15}/>Déconnecter</Button></>}</div>
   {['verified','synced'].includes(connection.status)&&<ConnectionSelection connection={connection} disabled={busy||!hub.can_manage} onSave={calendars=>run(()=>api.selectConnection(connection.id,{calendar_ids:calendars,folder_ids:connection.selected_folder_ids||[],expected_revision:connection.revision}),'Périmètre enregistré. Vous pouvez lancer la synchronisation.')} onSync={()=>run(()=>api.syncConnection(connection.id,{expected_revision:connection.revision}),'Agendas synchronisés.')}/>}
   {connection.last_sync_at&&<small>Dernière synchronisation : {new Date(connection.last_sync_at).toLocaleString('fr-FR')}</small>}
  </article>)}</div>
 </section>;
}
function ConnectionSelection({connection,disabled,onSave,onSync}:{connection:Connection;disabled:boolean;onSave:(calendars:string[])=>Promise<unknown>;onSync:()=>Promise<unknown>}){
 const [calendars,setCalendars]=useState(connection.selected_calendar_ids||[]);
 useEffect(()=>{setCalendars(connection.selected_calendar_ids||[]);},[connection.revision]);
 const toggle=(items:string[],id:string)=>items.includes(id)?items.filter(item=>item!==id):[...items,id];
 const dirty=!sameMailFolders(calendars,connection.selected_calendar_ids);
 return <div className="connection-selection">{dirty&&<p role="status">Enregistrez vos choix avant de synchroniser.</p>}{connection.calendars?.length>0&&<fieldset><legend>Agendas</legend>{connection.calendars.map(item=><label key={item.id}><input type="checkbox" checked={calendars.includes(item.id)} onChange={()=>setCalendars(previous=>toggle(previous,item.id))} disabled={disabled}/>{item.name}</label>)}</fieldset>}<div className="connection-buttons"><Button variant="outline" size="sm" disabled={disabled||!dirty} onClick={()=>void onSave(calendars)}>Enregistrer la sélection</Button><Button size="sm" disabled={disabled||dirty||!connection.selected_calendar_ids.length} onClick={()=>void onSync()}><RefreshCw size={15}/>Synchroniser les agendas</Button></div></div>;
}

export function ConnectionsPage(){
 const {session}=useWorkspace();
 return <main className="content connections-page"><div className="page-heading"><div><h1>Connexions</h1><p>Accédez à Outlook et gérez vos agendas.</p></div>{session?.auth_required&&<Button variant="outline" asChild><a href="#/connexion">Configurer mon espace<ArrowRight size={15}/></a></Button>}</div><ConnectionManager/></main>;
}

export function OnboardingPage(){
 const {session}=useWorkspace();
 return session?.public_demo?<ConnectionsPage/>:<OnboardingSteps/>;
}

function OnboardingSteps(){
 const {api}=useWorkspace();const [step,setStep]=useState(0),[progress,setProgress]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;api.onboarding().then((value:any)=>{if(!active)return;let saved=value;if(value.persist_in_browser){try{const local=JSON.parse(localStorage.getItem(introKey)||'null');if(local&&Array.isArray(local.completed_steps)){const completed=local.completed_steps.filter((item:unknown)=>typeof item==='string'&&steps.some(step=>step.id===item));saved={...value,completed_steps:[...new Set(completed)],dismissed:local.dismissed===true};}}catch{/* Keep the server's empty demonstration progress. */}}setProgress(saved);const next=steps.findIndex(item=>!saved.completed_steps?.includes(item.id));setStep(next<0?4:next);}).catch((cause:unknown)=>{if(active)setError(describe(cause));});return()=>{active=false;};},[api]);
 async function next(dismiss=false){if(!progress||busy)return;setBusy(true);setError('');try{const completed=[...new Set([...(progress.completed_steps||[]),steps[step]!.id])];const dismissed=dismiss||(step===4&&completed.length<steps.length);if(progress.persist_in_browser){localStorage.setItem(introKey,JSON.stringify({completed_steps:completed,dismissed,completed:completed.length===steps.length}));setProgress({...progress,completed_steps:completed,dismissed});}else setProgress(await api.saveOnboarding({completed_steps:completed,dismissed,expected_revision:progress.revision}));if(dismiss||step===4)location.hash='#/';else setStep(value=>value+1);}catch(failure){setError(describe(failure));}finally{setBusy(false);}}
 return <main className="content onboarding-page"><a className="back-link" href="#/"><ArrowLeft size={15}/>Revenir à l’espace travaux</a><div className="page-heading"><div><h1>Configurer les connexions</h1><p>Retrouvez les raccourcis vers Outlook et les réglages utiles à votre espace.</p></div></div><div className="onboarding-layout"><nav aria-label="Étapes de première connexion">{steps.map((item,index)=><button key={item.id} className={step===index?'active':''} aria-current={step===index?'step':undefined} onClick={()=>setStep(index)} disabled={busy}><span>{progress?.completed_steps?.includes(item.id)?<Check size={14}/>:index+1}</span>{item.name}<ChevronRight size={14}/></button>)}</nav><section className="onboarding-body" aria-labelledby="setup-step-title"><h2 id="setup-step-title">{steps[step]!.name}</h2>{!progress&&!error&&<p role="status">Chargement du parcours…</p>}
   {step===0&&<div className="onboarding-welcome"><Mail size={28}/><h3>Retrouvez vos outils</h3><p>Consultez vos courriels dans Outlook et retrouvez les pièces et rendez-vous déjà rattachés à vos dossiers dans Mandat.</p></div>}
   {step===1&&<ConnectionManager section="email"/>}{step===2&&<><ConnectionManager section="calendars"/><Button variant="link" asChild><a href="#/agenda">Consulter les rendez-vous déjà importés<ExternalLink size={14}/></a></Button></>}
   {step===3&&<><p>Les rappels peuvent renvoyer vers le dossier sans recopier le contenu d’un courriel. Le canal externe se configure séparément et reste désactivé tant que l’appairage n’est pas terminé.</p><Button variant="outline" asChild><a href="#/assistant?settings=notifications">Configurer les notifications<ArrowRight size={15}/></a></Button><p className="settings-note">Vous pouvez continuer et choisir votre canal plus tard.</p></>}
   {step===4&&<><h3>Fin du parcours</h3><p>Les raccourcis et réglages sont disponibles à tout moment dans Connexions.</p><div className="onboarding-destinations"><a href="#/">Retrouver les chantiers<ArrowRight size={16}/></a><a href="#/agenda">Consulter l’agenda<ArrowRight size={16}/></a><a href="#/assistant">Ouvrir l’assistant<ArrowRight size={16}/></a></div></>}
   {error&&<p className="form-error" role="alert">{error}</p>}<footer className="onboarding-footer"><Button variant="ghost" disabled={busy||!progress} onClick={()=>void next(true)}>Configurer plus tard</Button><Button disabled={busy||!progress} onClick={()=>void next()}>{busy?'Enregistrement…':step===4?'Ouvrir mon espace':'Continuer'}<ArrowRight size={15}/></Button></footer>
  </section></div></main>;
}

