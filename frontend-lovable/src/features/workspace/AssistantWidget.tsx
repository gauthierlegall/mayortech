import {lazy,Suspense,useEffect,useRef,useState,type CSSProperties} from 'react';
import {MessageSquare,Settings2,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {assistantOpenEvent,openAssistant,type OpenAssistantDetail} from './assistant-events';
import {widgetViewport} from './assistant-widget-model.mjs';
import {useWorkspace} from './context';
import {MandatAssistantExample} from './MandatAssistantExample';
import {usesMandatPublicDemo} from './workspace-presentation.mjs';
import './assistant-widget.css';
export {openAssistant};
const ConversationBody=lazy(()=>import('./Conversation').then(module=>({default:module.ConversationBody})));

export function AssistantWidget({projectId}:{projectId?:string}){
 const {session}=useWorkspace();
 const [open,setOpen]=useState(false),[started,setStarted]=useState(false),[requestedProject,setRequestedProject]=useState<string|undefined>(projectId),[geometry,setGeometry]=useState(()=>widgetViewport({layoutHeight:window.innerHeight,visibleHeight:window.visualViewport?.height||window.innerHeight,offsetTop:window.visualViewport?.offsetTop||0,mobile:window.innerWidth<=640}));
 const panel=useRef<HTMLElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 const currentProject=useRef(projectId);currentProject.current=projectId;
 function show(context?:string){returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setRequestedProject(context||currentProject.current);setStarted(true);setOpen(true);}
 function reduce(restore=true){setOpen(false);if(restore)requestAnimationFrame(()=>{const target=returnFocus.current;target?.isConnected&&target.focus();});}
 useEffect(()=>{
  const handler=(event:Event)=>show((event as CustomEvent<OpenAssistantDetail>).detail?.projectId);
  window.addEventListener(assistantOpenEvent,handler);return()=>window.removeEventListener(assistantOpenEvent,handler);
 },[]);
 useEffect(()=>{
  const measure=()=>setGeometry(widgetViewport({layoutHeight:window.innerHeight,visibleHeight:window.visualViewport?.height||window.innerHeight,offsetTop:window.visualViewport?.offsetTop||0,mobile:window.innerWidth<=640}));
  window.addEventListener('resize',measure);window.visualViewport?.addEventListener('resize',measure);window.visualViewport?.addEventListener('scroll',measure);
  return()=>{window.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('scroll',measure);};
 },[]);
 useEffect(()=>{if(!open)return;requestAnimationFrame(()=>panel.current?.focus());const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('[role="dialog"][data-state="open"]')){event.preventDefault();reduce();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[open]);
 const style={'--assistant-popup-bottom':`${geometry.bottom}px`,'--assistant-popup-height':`${geometry.height}px`,'--assistant-launcher-bottom':`${geometry.launcherBottom}px`} as CSSProperties;
 return <div className="assistant-widget" style={style} data-keyboard={geometry.keyboard?'true':'false'}>
  {started&&<section ref={panel} hidden={!open} inert={!open} role="dialog" aria-modal="false" id="assistant-popup" aria-labelledby="assistant-popup-title" tabIndex={-1} className="assistant-popup">
   <header className="assistant-popup-heading"><div><MessageSquare size={18}/><h2 id="assistant-popup-title">Assistant</h2></div><div><Button variant="ghost" size="icon" title="Notifications et Telegram" aria-label="Notifications et Telegram" asChild><a href="#/assistant?settings=notifications" onClick={()=>reduce(false)}><Settings2 size={18}/></a></Button><Button variant="ghost" size="icon" aria-label="Fermer le chat" title="Fermer le chat" onClick={()=>reduce()}><X size={18}/></Button></div></header>
   <div className="assistant-popup-content">
    {usesMandatPublicDemo(session)?<MandatAssistantExample projectId={requestedProject} onNavigate={()=>reduce(false)}/>:
     <Suspense fallback={<p role="status" className="assistant-popup-loading">Ouverture de votre conversation…</p>}>
      <ConversationBody initialProjectId={requestedProject} suggestedProjectId={projectId||requestedProject} persistent floating onNavigate={()=>reduce(false)}/>
     </Suspense>}
   </div>
  </section>}
 </div>;
}
