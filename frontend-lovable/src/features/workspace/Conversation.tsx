import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUp,ExternalLink,History,MessageSquare,Plus,RefreshCw,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {SourcePreview} from './SourcePreview';
import {registerPreserver,preservePanels} from './panel-lifecycle';
import {NotificationSettings} from './NotificationSettings';
import {CopilotStudio,SubventionRadarPanel,type SubventionAid} from './CopilotStudio';
import {assistantSessionIdentity,initialThread} from './assistant-widget-model.mjs';
import {AssistantChangeCard} from './AssistantChangeCard';
import {canRequestChange,messageAttempt} from './assistant-change-model.mjs';
import './conversation.css';

interface Citation {kind?:string;source_id?:string;calendar_event_id?:string;href?:string;quote:string;title?:string;project_id?:string;project_name?:string}
interface Message {id:string;role:'user'|'assistant';content:string;mode:string;citations:Citation[];warnings:string[];channel:string;created_at:string;context?:{change_proposal_id?:string;scope_project_id?:string}}
interface Thread {id:string;title:string;project_id:string|null;version:number;updated_at:string;messages?:Message[]}
const allDrafts=new Map<string,string>();
const rememberedThreads=new Map<string,string>();
let draftIdentity='';
const failureText=(cause:unknown)=>cause instanceof Error?cause.message:'La conversation ne peut pas être chargée. Réessayez.';
const suggestions=['Résume la situation actuelle','Pourquoi la livraison est-elle reportée ?','Retrouve le dernier devis validé'];
const changeSuggestions=['Mets le statut à Terminé','Crée une action : vérifier les accès','Ajoute une note : point chantier à préparer'];

type ConversationBodyProps={projectId?:string;initialProjectId?:string;suggestedProjectId?:string;onSource?:(id:string)=>void;onNavigate?:()=>void;compact?:boolean;persistent?:boolean;floating?:boolean};
export function ConversationBody(props:ConversationBodyProps){
 const {session}=useWorkspace(),identity=assistantSessionIdentity(session);
 if(identity!==draftIdentity){allDrafts.clear();rememberedThreads.clear();draftIdentity=identity;}
 if(session?.public_demo===true)return <PublicConversationExample key={props.projectId||props.suggestedProjectId||'all'} projectId={props.projectId||props.suggestedProjectId} onNavigate={props.onNavigate}/>;
 return <ConversationSessionBody key={identity} {...props} identity={identity}/>;
}

function PublicConversationExample({projectId,onNavigate}:{projectId?:string;onNavigate?:()=>void}){
 const {state}=useWorkspace();
 const [choice,setChoice]=useState<'situation'|'actions'|null>(null);
 const active=state.projects.filter(project=>project.status==='En cours');
 const project=state.projects.find(item=>item.id===projectId)||active[0]||state.projects[0];
 const actions=project?state.actions.filter(action=>action.projectId===project.id&&action.status!=='Terminé'):[];
 return <section className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4" aria-label="Exemple de réponse de l’assistant">
  <div><h2 className="font-semibold">Questions sur le dossier</h2><p>Choisissez une question pour consulter la situation ou les actions à suivre.</p></div>
  {project&&<>
   <div className="flex flex-wrap gap-2">
    <Button variant="outline" size="sm" aria-pressed={choice==='situation'} onClick={()=>setChoice('situation')}>Où en est le chantier ?</Button>
    <Button variant="outline" size="sm" aria-pressed={choice==='actions'} onClick={()=>setChoice('actions')}>Quelles sont les actions à suivre ?</Button>
   </div>
   {choice&&<article className="conversation-message assistant" aria-live="polite">
    <header><strong>{project.title}</strong></header>
    {choice==='situation'?<div className="conversation-text"><p>{project.status||'Statut à préciser'}.{project.owner?' Responsable : '+project.owner+'.':''}</p><p>{project.pendingCount?project.pendingCount+' information(s) à vérifier dans le dossier.':'Les informations disponibles sont détaillées dans le dossier.'}</p></div>:
     actions.length?<ul className="list-disc space-y-1 pl-5">{actions.slice(0,5).map(action=><li key={action.id}>{action.title}{action.owner?' · '+action.owner:''}</li>)}</ul>:<p>Aucune action confirmée n’est affichée pour ce dossier.</p>}
    <Button variant="link" asChild><a href={'#/chantiers/'+encodeURIComponent(project.id)} onClick={onNavigate}>Voir le dossier source <ExternalLink size={13} aria-hidden="true"/></a></Button>
   </article>}
  </>}
 </section>;
}
function ConversationSessionBody({projectId,initialProjectId,suggestedProjectId,onSource,onNavigate,compact=false,persistent=false,floating=false,identity}:ConversationBodyProps&{identity:string}){
 const drafts={get:(key:string)=>allDrafts.get(identity+':'+key),set:(key:string,value:string)=>allDrafts.set(identity+':'+key,value),delete:(key:string)=>allDrafts.delete(identity+':'+key)};
 const rememberedThread=rememberedThreads.get(identity)||null,setRemembered=(id:string|null)=>{if(id)rememberedThreads.set(identity,id);else rememberedThreads.delete(identity);};
 const {api,state,session,bootstrap,refresh}=useWorkspace();const [threads,setThreads]=useState<Thread[]>([]),[thread,setThread]=useState<Thread|null>(null),[scope,setScope]=useState(projectId||initialProjectId||''),[question,setQuestion]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[source,setSource]=useState<{id:string;focus:HTMLElement|null}|null>(null),[remove,setRemove]=useState(false),[historyOpen,setHistoryOpen]=useState(false),[intent,setIntent]=useState<'question'|'change'>('question');
 const initialScope=useRef(projectId||initialProjectId);
 const latest=useRef({thread,question,busy});latest.current={thread,question,busy};const pending=useRef<ReturnType<typeof messageAttempt>|null>(null),epoch=useRef(0),bottom=useRef<HTMLDivElement>(null),sending=useRef(false);
 const draftKey=thread?.id||`new:${projectId||scope||'all'}`;
 useEffect(()=>{setQuestion(drafts.get(draftKey)||'');},[draftKey]);
 useEffect(()=>registerPreserver(()=>{const value=latest.current;drafts.set(value.thread?.id||`new:${projectId||scope||'all'}`,value.question);if(value.busy&&!persistent)throw new Error('Attendez la réponse avant de quitter cette conversation.');},()=>Boolean(latest.current.question.trim()||latest.current.busy)),[projectId,scope,persistent]);
 async function loadThread(id:string){const token=++epoch.current;setLoading(true);setError('');try{const value=await api.conversation(id) as Thread;if(token===epoch.current){if(projectId&&value.project_id!==projectId)throw new Error('Ce fil appartient à un autre chantier.');setThread(value);setRemembered(value.id);setScope(value.project_id||'');setIntent('question');setHistoryOpen(false);}}catch(cause){if(token===epoch.current)setError(failureText(cause));}finally{if(token===epoch.current)setLoading(false);}}
 useEffect(()=>{let active=true;api.conversations().then((data:any)=>{if(!active)return;const list=(data.items||[]) as Thread[];setThreads(list);const choice=initialThread(list,projectId||initialScope.current,rememberedThread);if(choice)void loadThread(choice.id);else setLoading(false);}).catch((cause:unknown)=>{if(active){setError(failureText(cause));setLoading(false);}});return()=>{active=false;epoch.current++;};},[api,projectId]);
 useEffect(()=>{if(!thread?.id)return;let active=true;const id=thread.id;const timer=setInterval(()=>{if(document.visibilityState!=='visible'||latest.current.busy)return;api.conversation(id).then((value:any)=>{if(active&&value.version!==latest.current.thread?.version)setThread(value);}).catch(()=>{});},6000);return()=>{active=false;clearInterval(timer);};},[api,thread?.id]);
 useEffect(()=>{const messages=bottom.current?.parentElement;if(messages)messages.scrollTop=messages.scrollHeight;},[thread?.id,thread?.messages?.length,busy]);
 async function send(value:string){const content=value.trim();if(!content||sending.current||busy||loading)return;if(intent==='change'&&!canRequestChange(bootstrap,thread?.project_id||projectId||scope)){setError('Choisissez un dossier précis et un accès en modification pour préparer ce changement.');return;}sending.current=true;setBusy(true);setError('');let current=thread;try{if(!current){current=await api.createConversation({project_id:projectId||scope||null}) as Thread;setThread(current);setRemembered(current.id);setThreads(previous=>[current!,...previous]);}pending.current=messageAttempt(pending.current,{threadId:current.id,content,intent},()=>crypto.randomUUID());await api.chat(current.id,{content,client_id:pending.current.clientId,intent});const updated=await api.conversation(current.id) as Thread;setThread(updated);setThreads(previous=>[updated,...previous.filter(item=>item.id!==updated.id)]);drafts.delete(current.id);drafts.delete(`new:${projectId||scope||'all'}`);setQuestion('');pending.current=null;}catch(cause){setError(failureText(cause));setQuestion(content);}finally{sending.current=false;setBusy(false);}}
 function newThread(nextScope=projectId||scope){if(busy)return;drafts.set(draftKey,question);epoch.current++;setThread(null);setRemembered(null);setScope(nextScope||'');setIntent('question');setQuestion(drafts.get(`new:${nextScope||'all'}`)||'');setError('');setLoading(false);setHistoryOpen(false);pending.current=null;}
 const list=threads.filter(item=>!projectId||item.project_id===projectId),project=state.projects.find(item=>item.id===(thread?.project_id||scope||projectId));
 const suggestedProject=state.projects.find(item=>item.id===suggestedProjectId);
 const currentScope=thread?.project_id||scope||projectId||'';
 const changeAllowed=canRequestChange(bootstrap,currentScope),activeIntent=intent==='change'&&changeAllowed?'change':'question';
 useEffect(()=>{if(!changeAllowed)setIntent('question');},[changeAllowed]);
 const afterApplied=async(proposal:{project_id:string;plan:{operation:string}})=>{await refresh();window.dispatchEvent(new CustomEvent('travaux:assistant-change',{detail:{projectId:proposal.project_id,operation:proposal.plan.operation}}));};
 const openSource=(id:string)=>{if(onSource)onSource(id);else setSource({id,focus:document.activeElement instanceof HTMLElement?document.activeElement:null});};
 return <div className={`conversation-workspace${compact?' compact':''}${floating?' floating':''}${historyOpen?' show-history':''}`} >
  <aside className="conversation-history" aria-label="Historique des conversations"><header><span><History size={15}/>Conversations</span>{floating&&<Button variant="ghost" size="icon" aria-label="Revenir à la conversation" onClick={()=>setHistoryOpen(false)}><ArrowLeft size={17}/></Button>}<Button variant="ghost" size="icon" aria-label="Nouvelle conversation" disabled={busy} onClick={()=>newThread()}><Plus size={17}/></Button></header>{list.length?list.map(item=><button key={item.id} className={thread?.id===item.id?'selected':''} aria-pressed={thread?.id===item.id} disabled={busy} onClick={()=>{drafts.set(draftKey,question);void loadThread(item.id);}}><strong>{item.title}</strong><small>{state.projects.find(project=>project.id===item.project_id)?.title||'Tous les chantiers'}</small></button>):<p>Vos échanges s’afficheront ici.</p>}<small>Historique personnel conservé 30 jours. Toute modification du dossier demande votre confirmation.</small></aside>
  <section className="conversation-main" aria-label="Conversation avec l’assistant"><header className="conversation-context"><div><MessageSquare size={17}/><span>{project?.title||'Tous les chantiers autorisés'}</span></div><div>{floating&&<Button variant="ghost" size="icon" aria-label="Historique des conversations" aria-expanded={historyOpen} disabled={busy} onClick={()=>setHistoryOpen(value=>!value)}><History size={17}/></Button>}<Button className="conversation-new-mobile" variant="ghost" size="icon" aria-label="Nouvelle conversation" disabled={busy} onClick={()=>newThread()}><Plus size={16}/></Button>{thread&&<Button variant="ghost" size="icon" className="conversation-refresh" aria-label="Actualiser la conversation" disabled={busy} onClick={()=>void loadThread(thread.id)}><RefreshCw size={15}/></Button>}{thread&&<Button variant="ghost" size="icon" aria-label="Supprimer cette conversation" disabled={busy} onClick={()=>setRemove(true)}><Trash2 size={15}/></Button>}</div></header>
   {floating&&suggestedProject&&suggestedProject.id!==currentScope&&<div className="conversation-context-choice"><p>Chantier ouvert : <strong>{suggestedProject.title}</strong></p><Button variant="link" size="sm" disabled={busy||loading} onClick={()=>newThread(suggestedProject.id)}>Nouvelle conversation pour ce chantier</Button></div>}
   {!projectId&&!thread&&<label className="conversation-scope">Contexte de la prochaine conversation<select value={scope} onChange={event=>{drafts.set(draftKey,question);setScope(event.target.value);}}><option value="">Tous les chantiers autorisés</option>{state.projects.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
   <div className="conversation-messages" aria-live="polite" aria-busy={busy||loading}>{loading?<p role="status">Chargement des messages…</p>:!thread?.messages?.length?<div className="conversation-empty"><MessageSquare size={28}/><h2>Retrouvez le fil du chantier</h2><p>Interrogez ses courriels, documents, notes et informations confirmées. Les réponses conservent leurs sources ; les modifications sont proposées à votre confirmation.</p><div>{(activeIntent==='change'?changeSuggestions:suggestions).map(text=><Button key={text} variant="outline" size="sm" disabled={busy} onClick={()=>{setQuestion(text);if(activeIntent==='question')void send(text);}}>{text}</Button>)}</div></div>:thread.messages.map(message=><article className={`conversation-message ${message.role}`} key={message.id}><header><strong>{message.role==='user'?'Vous':'Assistant'}</strong><small>{message.channel==='telegram'?'Telegram · ':''}{new Date(message.created_at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</small></header><div className="conversation-text">{message.content}</div>{message.citations?.length>0&&<details className="conversation-sources"><summary>Sources ({message.citations.length})</summary>{message.citations.map((citation,index)=><article key={`${citation.source_id||citation.calendar_event_id}-${index}`}><blockquote>{citation.quote}</blockquote><Button variant="link" size="sm" onClick={()=>{if(citation.kind==='calendar'&&citation.calendar_event_id){const href=citation.href?.startsWith('#/agenda?')?citation.href:`#/agenda?event=${encodeURIComponent(citation.calendar_event_id)}`;void preservePanels().then(()=>{location.hash=href;onNavigate?.();}).catch(()=>{});}else if(citation.source_id)openSource(citation.source_id);}}>{citation.title||citation.project_name||'Ouvrir la source'}<ExternalLink size={12}/></Button></article>)}</details>}{message.warnings?.map((warning,index)=><p className="conversation-warning" key={index}>{warning}</p>)}{message.role==='assistant'&&message.mode==='change_proposal'&&(thread?.project_id&&message.context?.scope_project_id===thread.project_id&&message.context?.change_proposal_id?<AssistantChangeCard key={message.context.change_proposal_id} id={message.context.change_proposal_id} projectId={thread.project_id} conversationId={thread.id} onApplied={afterApplied} autoReveal={message.id===thread.messages?.at(-1)?.id}/>:<p className="conversation-warning" role="alert">La proposition ne correspond pas au dossier de cette conversation. Aucune modification n’est possible.</p>)}</article>)}{busy&&<p className="conversation-working" role="status">{activeIntent==='change'?'Préparation de la proposition…':'Lecture des sources du dossier…'}</p>}<div ref={bottom}/></div>
   <form className="conversation-composer" onSubmit={event=>{event.preventDefault();void send(question);}}>
    <fieldset className="conversation-intent" disabled={busy||loading}><legend className="sr-only">Type de demande</legend>
     <label className={activeIntent==='question'?'selected':''}><input type="radio" name={`chat-intent-${projectId||'global'}`} value="question" checked={activeIntent==='question'} onChange={()=>{setIntent('question');setError('');}}/>Poser une question</label>
     <label className={`${activeIntent==='change'?'selected':''}${!changeAllowed?' unavailable':''}`}><input type="radio" name={`chat-intent-${projectId||'global'}`} value="change" checked={activeIntent==='change'} disabled={!changeAllowed} onChange={()=>{setIntent('change');setError('');}}/>Modifier le dossier</label>
    </fieldset>
    {!currentScope&&<small className="conversation-intent-hint">Choisissez un dossier précis pour préparer une modification.</small>}
    {currentScope&&!changeAllowed&&<small className="conversation-intent-hint">Votre accès à ce dossier est en lecture seule.</small>}
    {error&&<p role="alert">{error}</p>}
    <label htmlFor={`chat-question-${projectId||'global'}`} className="sr-only">{activeIntent==='change'?'Modification souhaitée':'Votre question'}</label>
    <div><textarea id={`chat-question-${projectId||'global'}`} value={question} maxLength={2000} rows={2} placeholder={activeIntent==='change'?'Ex. Mets le statut à Terminé…':'Posez une question sur les chantiers…'} disabled={busy||loading} onChange={event=>{setQuestion(event.target.value);drafts.set(draftKey,event.target.value);}} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void send(question);}}}/><Button type="submit" size="icon" aria-label={activeIntent==='change'?'Préparer la modification':'Envoyer la question'} disabled={busy||loading||!question.trim()}><ArrowUp size={18}/></Button></div>
    <small>{session?.public_demo?'Démonstration : utilisez uniquement des informations fictives.':activeIntent==='change'?'Relisez puis confirmez la proposition avant toute modification du dossier.':'Les réponses s’appuient sur les données autorisées et leurs sources.'}</small>
   </form>
  </section>
  <SourcePreview api={api} sourceId={source?.id||null} returnFocus={source?.focus||null} onClose={()=>setSource(null)}/>
  <Dialog open={remove} onOpenChange={setRemove}><DialogContent><DialogTitle>Supprimer cette conversation ?</DialogTitle><DialogDescription>Ses messages seront retirés de votre historique. Les chantiers et leurs sources restent conservés.</DialogDescription><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setRemove(false)}>Conserver</Button><Button disabled={busy} onClick={async()=>{if(!thread)return;setBusy(true);try{await api.deleteConversation(thread.id);drafts.delete(thread.id);setRemembered(null);setThreads(previous=>previous.filter(item=>item.id!==thread.id));setThread(null);setQuestion('');setRemove(false);}catch(cause){setError(failureText(cause));}finally{setBusy(false);}}}>Supprimer le fil</Button></div></DialogContent></Dialog>
 </div>;
}

export function ProjectConversation({open,projectId,onClose,onSource}:{open:boolean;projectId:string;onClose:()=>void;onSource:(id:string)=>void}){return <Dialog open={open} onOpenChange={value=>{if(!value)void preservePanels().then(onClose).catch(()=>{});}}><DialogContent className="project-conversation-dialog"><DialogTitle>Assistant du chantier</DialogTitle><DialogDescription>Conversation personnelle, mémoire du chantier et sources vérifiables.</DialogDescription>{open&&<ConversationBody projectId={projectId} onSource={onSource} compact/>}</DialogContent></Dialog>;}

type AssistantTab='atelier'|'chat'|'subventions'|'notifications';

function readAssistantHashState():{tab:AssistantTab;expert?:string}{
 if(typeof window==='undefined')return {tab:'atelier'};
 const params=new URLSearchParams(window.location.hash.split('?')[1]||'');
 if(params.get('settings')==='notifications'||params.get('tab')==='notifications')return {tab:'notifications'};
 const tabParam=params.get('tab');
 const expert=params.get('expert')||undefined;
 if(tabParam==='chat')return {tab:'chat',expert};
 if(tabParam==='subventions')return {tab:'subventions',expert};
 return {tab:'atelier',expert};
}

export function ConversationPage() {
 const [{tab:activeTab,expert:expertParam},setHashState]=useState<{tab:AssistantTab;expert?:string}>(readAssistantHashState);
 const [injectedPrompt,setInjectedPrompt]=useState<string|undefined>(undefined);
 const [injectedAid,setInjectedAid]=useState<SubventionAid|null>(null);
 useEffect(()=>{
  const changed=()=>setHashState(readAssistantHashState());
  window.addEventListener('hashchange',changed);
  return()=>window.removeEventListener('hashchange',changed);
 },[]);

 function selectTab(nextTab:AssistantTab,expert?:string){
  setHashState({tab:nextTab,expert});
  const params=new URLSearchParams();
  if(nextTab==='notifications')params.set('settings','notifications');
  else if(nextTab!=='atelier')params.set('tab',nextTab);
  if(expert&&nextTab==='atelier')params.set('expert',expert);
  const nextHash=`#/assistant${params.size?'?'+params.toString():''}`;
  if(typeof window!=='undefined'&&window.location.hash!==nextHash){
   window.history.replaceState(window.history.state,'',nextHash);
  }
 }

 const handleDraftSubvention=(aid:SubventionAid)=>{
  setInjectedPrompt(aid.promptDraft);
  setInjectedAid(aid);
  selectTab('atelier','finances');
 };

 return <main className="content assistant-page max-w-7xl mx-auto">
  <div className="page-heading">
   <div>
    <h1>Copilote IA & Studio Municipal</h1>
    <p>Préparation d’actes sourcée CGCT, chat sur vos dossiers, veille subventions et alertes Telegram.</p>
   </div>
  </div>
  <nav className="assistant-page-tabs" aria-label="Espaces de l’assistant">
   <Button variant={activeTab==='atelier'?'secondary':'ghost'} aria-pressed={activeTab==='atelier'} onClick={()=>selectTab('atelier',expertParam)}>Atelier IA & Juridique</Button>
   <Button variant={activeTab==='chat'?'secondary':'ghost'} aria-pressed={activeTab==='chat'} onClick={()=>selectTab('chat')}>Chat & Dossiers</Button>
   <Button variant={activeTab==='subventions'?'secondary':'ghost'} aria-pressed={activeTab==='subventions'} onClick={()=>selectTab('subventions')}>Radar Subventions</Button>
   <Button variant={activeTab==='notifications'?'secondary':'ghost'} aria-pressed={activeTab==='notifications'} onClick={()=>void preservePanels().then(()=>selectTab('notifications')).catch(()=>{})}>Notifications et Telegram</Button>
  </nav>
  {activeTab==='atelier'&&<CopilotStudio initialExpertId={expertParam} injectedPrompt={injectedPrompt} injectedAid={injectedAid}/>}
  {activeTab==='chat'&&<div className="rounded-[6px] overflow-hidden"><ConversationBody persistent/></div>}
  {activeTab==='subventions'&&<SubventionRadarPanel onSelectForDraft={handleDraftSubvention}/>}
  {activeTab==='notifications'&&<NotificationSettings/>}
 </main>;
}
