import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Plus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {SourcePreview} from './SourcePreview';
import {createNativeAction} from './native-actions';
import {registerPreserver} from './panel-lifecycle';
import {OutlookLink} from './OutlookLink';
// @ts-ignore Framework-neutral view shared with the legacy workspace.
import {mountMailView,normalizeMail} from '../../../../web/mail.js';
// @ts-ignore Shared parser used by legacy deep links.
import {readMailboxLocation} from '../../../../web/mailbox.js';
import './mail-layout.css';
import '../../../../web/mail-splitter.css';

type MailController={destroy:()=>void;flush?:()=>Promise<void>;readonly dirty?:boolean};
const mountProjectMail=mountMailView as unknown as (container:HTMLElement,options:any)=>MailController|Promise<MailController>;

export function projectMailDestination(projectId:string,href:string){
 const match=/^#\/(?:mail|messagerie)(?:\/([^/?]+))?(?:\?.*)?$/.exec(href);
 if(!match)return href;
 const query=new URLSearchParams({view:'exchanges'});
 if(match[1]){try{query.set('mail',decodeURIComponent(match[1]));}catch{return href;}}
 return '#/chantiers/'+encodeURIComponent(projectId)+'?'+query;
}

export function Mail({projectId,initialId}:{projectId?:string;initialId?:string}){
 if(projectId)return <ProjectMail key={projectId} projectId={projectId} initialId={initialId}/>;
 const sourceId=initialId||(readMailboxLocation(window.location.hash,window.location.search).mailId??undefined);
 return <OutlookPage key={sourceId||'outlook'} sourceId={sourceId}/>;
}

function OutlookPage({sourceId}:{sourceId?:string}){
 const {api}=useWorkspace();
 const [preview,setPreview]=useState(sourceId||null);
 const sourceLink=useRef<HTMLButtonElement>(null);
 return <main className="content">
  <div className="page-heading"><div><h1>Messagerie Outlook</h1><p>Consultez et envoyez vos courriels dans Outlook. Les sources déjà rattachées restent accessibles depuis les dossiers.</p></div></div>
  <div className="flex flex-wrap items-center gap-3">
   <OutlookLink/>
   {sourceId&&<Button ref={sourceLink} variant="outline" onClick={()=>setPreview(sourceId)}>Consulter la source liée</Button>}
  </div>
  <SourcePreview api={api} sourceId={preview} returnFocus={sourceLink.current} onClose={()=>setPreview(null)}/>
 </main>;
}

function ProjectMail({projectId,initialId}:{projectId:string;initialId?:string}){
 const {state,api,session,bootstrap,refresh}=useWorkspace();
 const container=useRef<HTMLDivElement>(null);
 const pending=useRef(false),focus=useRef<HTMLButtonElement>(null);
 const [error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [source,setSource]=useState<{id:string;focus:HTMLElement|null}|null>(null);
 const [selected,setSelected]=useState<any>(null),[target,setTarget]=useState<HTMLElement|null>(null);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[actionError,setActionError]=useState(''),[notice,setNotice]=useState('');
 const canWrite=bootstrap?.permissions?.workspace?.write===true&&bootstrap?.access?.projects?.[projectId]?.write!==false;
 const canAssign=bootstrap?.permissions?.mail?.write===true;
 const fictitious=session?.public_demo===true||(session?.demo===true&&session?.auth_required===false);
 useEffect(()=>{
  if(!container.current)return;
  let disposed=false,handle:MailController|null=null,messageEpoch=0;
  const surface=document.createElement('div');
  surface.className='integrated-mail-surface';
  container.current.replaceChildren(surface);
  setError('');setSelected(null);setTarget(null);
  const updateLinks=()=>{
   if(disposed)return;
   for(const anchor of surface.querySelectorAll<HTMLAnchorElement>('a[href]')){
    const href=anchor.getAttribute('href')||'',next=projectMailDestination(projectId,href);
    if(next!==href)anchor.setAttribute('href',next);
   }
   const article=surface.querySelector('.mail-message');
   let slot=article?.querySelector<HTMLElement>('[data-context-mail-actions]')??null;
   if(article&&!slot){
    slot=document.createElement('div');
    slot.dataset.contextMailActions='';
    slot.className='flex flex-wrap items-center gap-2 border-t pt-4 mt-4';
    article.append(slot);
   }
   setTarget(previous=>previous===slot?previous:slot);
  };
  const observer=new MutationObserver(updateLinks);
  observer.observe(surface,{subtree:true,childList:true});
  const projects=state.projects.map(project=>({...project,name:project.title,reference:project.ref}));
  const attachedMail=Promise.resolve().then(()=>{
   if(disposed)return null;
   return (mountProjectMail as any)(surface,{
    api:{...api,
     assign:canAssign?api.assign:undefined,
     mailMessage:async(id:string,options:unknown)=>{
      const epoch=++messageEpoch;
      const response=await api.mailMessage(id,options),raw=response?.source??response,mail=normalizeMail(raw);
      if(!disposed&&epoch===messageEpoch)setSelected(mail.id===id&&mail.projectIds.includes(projectId)&&typeof raw.body==='string'?raw:null);
      return response;
     },
    },
    projects,mailId:initialId??null,initialFilters:{project_id:projectId},contextual:true,demo:fictitious&&!session?.public_demo,
    onNavigate:(href:string)=>{window.location.hash=projectMailDestination(projectId,href);},
   });
  }).then(instance=>{
   if(disposed){instance?.destroy();return null;}
   handle=instance;
   return instance;
  }).catch(cause=>{
   if(!disposed)setError(cause instanceof Error?cause.message:'Impossible de charger les courriels rattachés.');
   return null;
  });
  const unregister=registerPreserver(async()=>{await (handle??(await attachedMail as any))?.flush?.();},()=>Boolean(handle?.dirty));
  return()=>{disposed=true;observer.disconnect();unregister();handle?.destroy();surface.remove();};
 },[api,projectId,initialId,retry,canAssign,fictitious,session?.public_demo,state.projects]);

 return <section className="mail-section integrated-panel" aria-label="Courriels rattachés">
  <div className="mb-3"><OutlookLink variant="outline"/></div>
  {error&&<div className="source-callout" role="alert"><p>{error}</p><Button variant="outline" onClick={()=>setRetry(value=>value+1)}>Réessayer</Button></div>}
  <div ref={container} onClickCapture={event=>{
   const button=(event.target as Element).closest<HTMLElement>('[data-mail-source]');
   if(!button?.dataset.mailSource)return;
   event.preventDefault();event.stopPropagation();setSource({id:button.dataset.mailSource,focus:button});
  }}/>
  {target&&selected&&canWrite&&!fictitious&&createPortal(
   <Button ref={focus} variant="outline" size="sm" onClick={()=>{setActionError('');setNotice('');setOpen(true);}}><Plus size={15}/>Créer une action</Button>,target)}
  {notice&&<p role="status">{notice}</p>}
  <Dialog open={open} onOpenChange={value=>{if(!pending.current)setOpen(value);}}>
   <DialogContent className="max-h-[90dvh] overflow-y-auto" onCloseAutoFocus={event=>{event.preventDefault();focus.current?.focus();}}>
    <DialogTitle>Créer une action</DialogTitle>
    <DialogDescription>Ajoutez une action liée à ce courriel dans le dossier ouvert.</DialogDescription>
    {selected&&<form className="form-stack" onSubmit={async event=>{
     event.preventDefault();
     if(pending.current||!canWrite||fictitious)return;
     const mail=normalizeMail(selected),data=new FormData(event.currentTarget);
     if(!mail.projectIds.includes(projectId))return;
     pending.current=true;setBusy(true);setActionError('');
     try{
      await createNativeAction(api,projectId,{
       title:String(data.get('title')||'').trim(),
       description:String(data.get('description')||''),
       owner:'',
       dueDate:String(data.get('due')||''),
       priority:'Normale',
       status:'À faire',
       sourceUrl:'#/mail/'+encodeURIComponent(mail.id),
      });
      setOpen(false);setNotice('Action créée dans le dossier.');void refresh().catch(()=>{});
     }catch(cause){setActionError(cause instanceof Error?cause.message:'L’action n’a pas pu être créée.');}
     finally{pending.current=false;setBusy(false);}
    }}>
     <label>Titre<input name="title" required maxLength={500} defaultValue={'Suivre : '+normalizeMail(selected).subject}/></label>
     <label>Échéance<input type="date" name="due"/></label>
     <label>Description<textarea name="description" maxLength={4000} rows={3}/></label>
     {actionError&&<p className="form-error" role="alert">{actionError}</p>}
     <Button type="submit" disabled={busy}>{busy?'Création…':'Créer l’action'}</Button>
    </form>}
   </DialogContent>
  </Dialog>
  <SourcePreview api={api} sourceId={source?.id??null} returnFocus={source?.focus??null} onClose={()=>setSource(null)}/>
 </section>;
}

