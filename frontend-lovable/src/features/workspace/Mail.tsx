import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Copy,FileText,Mail as MailIcon,Plus,Send,Sparkles} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {SourcePreview} from './SourcePreview';
import {createNativeAction} from './native-actions';
import {registerPreserver} from './panel-lifecycle';
import {OutlookLink} from './OutlookLink';
import {usesMunicipalExamples} from './workspace-presentation.mjs';
import {LEGAL_CITATIONS} from './legalCitations';
import {LegalCitationBadge} from './LegalCitationBadge';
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

interface DemoMailItem {
 id:string;
 sender:string;
 senderEmail:string;
 subject:string;
 receivedAt:string;
 tag:string;
 dossierRef:string;
 dossierHref:string;
 citationId:string;
 defaultService:string;
 unread?:boolean;
 body:string;
 draftReply:string;
}

const DEMO_MUNICIPAL_MAILS: DemoMailItem[] = [
 {
  id:'mail-voirie-roseaux',
  sender:'Mme Claire Kergoat · Riveraine',
  senderEmail:'c.kergoat@exemple.local',
  subject:'Accès livraison et stationnement pendant les travaux Quai des Roseaux',
  receivedAt:'Aujourd’hui · 09:14',
  tag:'Voirie & Riverains',
  dossierRef:'ARR-2026-019',
  dossierHref:'#/workflows?dossier=ARR-2026-019',
  citationId:'cgct-l2121-29',
  defaultService:'CTM / Voirie',
  unread:true,
  body:'Bonjour Madame le Maire,\n\nNous avons bien reçu l’avis de travaux prévu Quai des Roseaux. Pouvez-vous nous confirmer les horaires de réouverture pour les accès riverains le soir ainsi que le maintien de la collecte des ordures ménagères ?\n\nBien cordialement,\nClaire Kergoat',
  draftReply:'Madame,\n\nEn réponse à votre courriel relatif à l’arrêté n° ARR-2026-019 réglementant la circulation Quai des Roseaux, je vous confirme que les interventions de voirie sont encadrées du lundi au vendredi de 8h30 à 17h00.\n\nLa circulation et les accès riverains sont rétablis chaque soir ainsi que le week-end, et la collecte des déchets ménagers est intégralement maintenue aux jours habituels.\n\nLe Centre Technique Municipal reste à votre écoute pour toute précision.\n\nBien cordialement,\nPour Mme le Maire,',
 },
 {
  id:'mail-prefecture-delais',
  sender:'Préfecture · Bureau du contrôle de légalité',
  senderEmail:'pref-legalite@exemple.local',
  subject:'Rappel calendrier convocation conseil municipal & note de synthèse',
  receivedAt:'Hier · 16:42',
  tag:'Légalité CGCT',
  dossierRef:'SEANCE-NOV-2026',
  dossierHref:'#/seances',
  citationId:'cgct-l2121-12',
  defaultService:'Secrétariat Général',
  unread:true,
  body:'Bonjour,\n\nPour vos prochaines séances portant sur le vote des subventions et le marché CVC de l’école, nous vous rappelons l’envoi de la convocation et de la note explicative de synthèse 5 jours francs avant la réunion pour les communes de 3 500 habitants et plus.\n\nCordialement,\nContrôle de légalité',
  draftReply:'Monsieur l’Attaché,\n\nNous accusons bonne réception de votre rappel concernant la préparation de la prochaine séance du Conseil municipal.\n\nL’ensemble des convocations, de l’ordre du jour et des notes explicatives de synthèse (art. L. 2121-12 du CGCT) est programmé avec respect strict du délai minimal de 5 jours francs avant la séance.\n\nRespectueusement,\nDirection Générale des Services',
 },
 {
  id:'mail-subvention-asso',
  sender:'Association Nautique des Rives',
  senderEmail:'tresorerie@asso-rives.exemple.local',
  subject:'Dépôt bilan certifié & RIB — Subvention exercice 2027',
  receivedAt:'14 déc. · 11:05',
  tag:'Vie associative',
  dossierRef:'DELIB-2026-031',
  dossierHref:'#/assistant?expert=deliberation',
  citationId:'loi-2000-321-art10',
  defaultService:'Finances M57',
  body:'Bonjour,\n\nSuite au vote annoncé de l’enveloppe subventions 2027, vous trouverez en pièce jointe notre RIB actualisé ainsi que le compte rendu financier de l’exercice clos.\n\nMerci pour votre retour,\nLe Bureau',
  draftReply:'Bonjour,\n\nNous vous remercions pour la transmission de votre RIB et de votre bilan financier dans le cadre de la préparation du rapport au Conseil municipal.\n\nVotre dossier est désormais complet pour examen en commission et versement après caractère exécutoire de la délibération et signature de convention le cas échéant (art. 10 de la loi n° 2000-321).\n\nBien cordialement,\nService Finances & Associations',
 },
 {
  id:'mail-cvc-marche',
  sender:'Atelier Thermique des Rives',
  senderEmail:'contact@thermique-rives.exemple.local',
  subject:'Lot 2 CVC École des Alizés — Phasage vacances scolaires',
  receivedAt:'12 déc. · 14:20',
  tag:'Commande Publique',
  dossierRef:'DELIB-2026-035',
  dossierHref:'#/dossiers',
  citationId:'ccp-l2123-1',
  defaultService:'Direction Générale',
  body:'Bonjour,\n\nSuite au dépôt de notre offre sur le profil acheteur pour le lot CVC de l’école des Alizés, nous confirmons que l’ensemble du raccordement en chaufferie sera réalisé pendant les congés scolaires.\n\nCordialement.',
  draftReply:'Bonjour,\n\nNous prenons bonne note de votre confirmation écrite relative au phasage hors temps scolaire pour le Lot 2 CVC de l’école des Alizés.\n\nVotre précision est annexée au dossier d’analyse des offres en procédure adaptée (art. L. 2123-1 du Code de la commande publique) en vue de l’examen par le Conseil municipal.\n\nCordialement,\nPôle Commande Publique & Travaux',
 },
];

function MunicipalMailDraftsPanel() {
 const [selectedId, setSelectedId] = useState<string>(DEMO_MUNICIPAL_MAILS[0].id);
 const [serviceById, setServiceById] = useState<Record<string, string>>({});
 const [draftsById, setDraftsById] = useState<Record<string, string>>({});

 const mail = DEMO_MUNICIPAL_MAILS.find((item) => item.id === selectedId) || DEMO_MUNICIPAL_MAILS[0];
 const currentService = serviceById[mail.id] || mail.defaultService;
 const activeDraft = draftsById[mail.id] ?? '';
 const citation = LEGAL_CITATIONS[mail.citationId];

 return (
  <section className="mt-6 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] overflow-hidden" aria-label="Boîte courriels et brouillons contextuels">
   <header className="px-4 py-3 bg-[#F4F1EA] border-b border-[#DDD7CB] flex flex-wrap items-center justify-between gap-2">
    <div className="flex items-center gap-2">
     <MailIcon size={15} className="text-[#4D4942]" aria-hidden="true" />
     <strong className="text-xs font-semibold text-[#171614]">Atelier Courriels & Brouillons de réponse (Exemples de recette)</strong>
    </div>
    <span className="text-[11px] font-mono text-[#706B62]">{DEMO_MUNICIPAL_MAILS.length} messages rattachés aux dossiers</span>
   </header>

   <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
    <aside className="border-b lg:border-b-0 lg:border-r border-[#DDD7CB] divide-y divide-[#DDD7CB] bg-[#FCFBF8]" aria-label="Liste des courriels entrants">
     {DEMO_MUNICIPAL_MAILS.map((item) => {
      const selected = item.id === mail.id;
      return (
       <button
        key={item.id}
        type="button"
        aria-pressed={selected}
        onClick={() => setSelectedId(item.id)}
        className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
         selected ? 'bg-[#ECE7DC]' : 'hover:bg-[#F4F1EA]'
        }`}
       >
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#706B62]">
         <span className="inline-flex items-center gap-1.5">
          {item.unread && <span className="w-1.5 h-1.5 rounded-full bg-[#171614]" aria-hidden="true" />}
          <span>{item.tag}</span>
         </span>
         <span>{item.receivedAt}</span>
        </div>
        <strong className="block text-xs font-semibold text-[#171614] leading-snug">{item.subject}</strong>
        <p className="text-[11px] text-[#4D4942] truncate">{item.sender}</p>
        <span className="inline-block text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#FFFFFF] border border-[#DDD7CB] text-[#4D4942]">
         {item.dossierRef}
        </span>
       </button>
      );
     })}
    </aside>

    <div className="p-4 sm:p-5 space-y-4 bg-[#FCFBF8] min-w-0">
     <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#DDD7CB]">
      <div className="min-w-0 space-y-1">
       <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#706B62]">
        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#F4F1EA] border border-[#DDD7CB] text-[#171614]">{mail.dossierRef}</span>
        <span>·</span>
        <span>{mail.receivedAt}</span>
       </div>
       <h2 className="text-base font-serif font-medium text-[#171614]">{mail.subject}</h2>
       <p className="text-xs text-[#4D4942]">De : <strong>{mail.sender}</strong> &lt;{mail.senderEmail}&gt;</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
       <label className="flex items-center gap-1.5 text-xs text-[#4D4942]">
        <span>Service :</span>
        <select
         aria-label="Service affecté"
         value={currentService}
         onChange={(e) => setServiceById((prev) => ({ ...prev, [mail.id]: e.target.value }))}
         className="h-8 px-2 text-xs rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-[#171614]"
        >
         <option value="Direction Générale">Direction Générale</option>
         <option value="Secrétariat Général">Secrétariat Général</option>
         <option value="CTM / Voirie">CTM / Voirie</option>
         <option value="Finances M57">Finances M57</option>
        </select>
       </label>
       <Button variant="outline" size="sm" asChild className="text-xs border-[#DDD7CB] bg-[#FFFFFF] hover:bg-[#ECE7DC] text-[#171614]">
        <a href={mail.dossierHref}>
         <FileText size={13} className="mr-1.5" aria-hidden="true" />
         Ouvrir le dossier lié
        </a>
       </Button>
      </div>
     </div>

     <div className="p-3.5 rounded-[4px] bg-[#FFFFFF] border border-[#DDD7CB] text-xs text-[#171614] whitespace-pre-line leading-relaxed">
      {mail.body}
     </div>

     <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <div className="flex flex-wrap items-center gap-2">
       <Button
        type="button"
        size="sm"
        onClick={() => {
         setDraftsById((prev) => ({ ...prev, [mail.id]: mail.draftReply }));
         toast.success('Brouillon de réponse contextuel préparé.');
        }}
        className="bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs cursor-pointer"
       >
        <Sparkles size={13} className="mr-1.5" aria-hidden="true" />
        Générer un brouillon de réponse
       </Button>
       <Button variant="outline" size="sm" asChild className="text-xs border-[#DDD7CB] bg-[#FFFFFF] hover:bg-[#ECE7DC] text-[#171614]">
        <a href="#/assistant?expert=courrier">
         <Send size={13} className="mr-1.5" aria-hidden="true" />
         Ouvrir dans l’Atelier IA
        </a>
       </Button>
      </div>
      {citation && (
       <div className="flex items-center gap-1.5 text-[11px] text-[#706B62]">
        <span>Référence :</span>
        <LegalCitationBadge citation={citation} />
       </div>
      )}
     </div>

     {activeDraft && (
      <div className="p-3.5 rounded-[4px] bg-[#F4F1EA] border border-[#DDD7CB] space-y-2.5">
       <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs font-semibold text-[#171614]">
         Brouillon prêt à relire ({currentService})
        </strong>
        <Button
         type="button"
         variant="outline"
         size="sm"
         onClick={async () => {
          try {
           await navigator.clipboard.writeText(activeDraft);
           toast.success('Brouillon copié pour Outlook.');
          } catch {
           toast.error('Impossible de copier le brouillon.');
          }
         }}
         className="text-xs border-[#DDD7CB] bg-[#FFFFFF] hover:bg-[#ECE7DC] text-[#171614] cursor-pointer"
        >
         <Copy size={13} className="mr-1.5" aria-hidden="true" />
         Copier la réponse pour Outlook
        </Button>
       </div>
       <textarea
        rows={9}
        aria-label="Texte du brouillon de réponse"
        value={activeDraft}
        onChange={(e) => setDraftsById((prev) => ({ ...prev, [mail.id]: e.target.value }))}
        className="w-full min-h-[196px] p-3 rounded-[4px] border border-[#DDD7CB] bg-[#FFFFFF] text-xs font-serif text-[#171614] leading-relaxed"
       />
      </div>
     )}
    </div>
   </div>
  </section>
 );
}

function OutlookPage({sourceId}:{sourceId?:string}){
 const {api,session}=useWorkspace();
 const [preview,setPreview]=useState(sourceId||null);
 const sourceLink=useRef<HTMLButtonElement>(null);
 return <main className="content">
  <div className="page-heading"><div><h1>Messagerie Outlook</h1><p>Consultez et envoyez vos courriels dans Outlook. Les sources déjà rattachées restent accessibles depuis les dossiers.</p></div></div>
  <div className="flex flex-wrap items-center gap-3">
   <OutlookLink/>
   {sourceId&&<Button ref={sourceLink} variant="outline" onClick={()=>setPreview(sourceId)}>Consulter la source liée</Button>}
  </div>
  {usesMunicipalExamples(session)&&<MunicipalMailDraftsPanel/>}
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

