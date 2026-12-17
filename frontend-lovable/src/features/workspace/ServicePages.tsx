import {useCallback,useEffect,useRef,useState} from 'react';
import {useLocation} from '@tanstack/react-router';
import {Check,ChevronLeft,ChevronRight,Mail} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {projectOf} from './ProjectPanels.types';
import {Actions} from './Actions';
import {formatDate} from './model';
import {SourcePreview} from './SourcePreview';
import './project-tracking.css';
import {resolveSummaryDestination} from './summary-redirect.mjs';
import {workspaceIdentity} from './workspace-scope.mjs';
const list=(value:any)=>Array.isArray(value)?value:value?.items||[];
const valueText=(value:any):string=>{
 if(value==null)return '—';
 if(typeof value==='string')return value;
 if(typeof value==='number'||typeof value==='boolean')return String(value);
 if(Array.isArray(value))return value.map(valueText).join(', ');
 if(typeof value==='object'){
  if('amount' in value&&value.amount!=null){
   const cur=value.currency==='EUR'?'€':value.currency?String(value.currency):'';
   return `${value.amount}${cur?' '+cur:''}${value.basis?' '+value.basis:''}`;
  }
  if(typeof value.label==='string'&&value.label)return value.label;
  if('value' in value&&value.value!==undefined)return valueText(value.value);
  return Object.entries(value).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>`${k} : ${valueText(v)}`).join(' · ');
 }
 return String(value);
};
const fieldLabel=(field:string)=>field.startsWith('action.')?'Action proposée':({progress:'Avancement',delivery_date:'Livraison',budget_raw:'Budget',contractor:'Entreprise',deadline:'Échéance'} as Record<string,string>)[field]||'Information à confirmer';
const reviewTitle=(field:string)=>field.startsWith('action.')?fieldLabel(field):({deadline:'Échéance proposée',delivery_date:'Livraison proposée'} as Record<string,string>)[field]||fieldLabel(field);
const displayReviewValue=(kind:string,value:unknown)=>kind==='date'&&typeof value==='string'?formatDate(value,value,true):valueText(value);

export function AllActions(){return <Actions/>;}

export function ReviewPage(){const {activeCommissionId}=useWorkspace();return <ReviewQueue key={activeCommissionId}/>;}

function ReviewQueue(){
 const {api,refresh,session,state,bootstrap}=useWorkspace();
 const canDecide=session?.public_demo!==true&&bootstrap?.permissions?.workspace?.write===true;
 const [reviews,setReviews]=useState<any[]>([]),[selected,setSelected]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[source,setSource]=useState<{id:string;focus:HTMLElement}|null>(null),[decision,setDecision]=useState(''),[busy,setBusy]=useState(false);
 const location=useLocation();
 const generation=useRef(0);
 const loadedRevisionRef=useRef<{projectId:string;revision:number}|null>(null);
 const scope=JSON.stringify(state.projects.map(project=>project.id));
 const projectId=new URLSearchParams(window.location.hash.split('?')[1]||'').get('project');
 const wanted=location.pathname.split('/')[2];
 const load=useCallback(async()=>{
  const token=++generation.current;setLoading(true);setError('');
  try{
   const items=list(await api.reviews());
   if(token!==generation.current)return;
   const authorized=new Set<string>(JSON.parse(scope));
   const filtered=items.filter((item:any)=>authorized.has(item.project_id)&&(!projectId||item.project_id===projectId));
   setReviews(filtered);setSelected(filtered.find((item:any)=>item.id===wanted)||filtered[0]||null);
  }catch(failure){
   if(token===generation.current){setReviews([]);setSelected(null);setError(failure instanceof Error?failure.message:'Les informations à vérifier ne peuvent pas être chargées.');}
  }finally{if(token===generation.current)setLoading(false);}
 },[api,scope,projectId,wanted]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 useEffect(()=>{
  const id=selected?.project_id;
  if(!id){loadedRevisionRef.current=null;return;}
  let active=true;
  loadedRevisionRef.current=null;
  void api.project(id).then((raw:unknown)=>{
   if(!active)return;
   const p=projectOf(raw);
   if(typeof p.revision==='number')loadedRevisionRef.current={projectId:id,revision:p.revision};
  }).catch(()=>{});
  return()=>{active=false;};
 },[api,selected?.project_id]);
 async function decide(kind:string,reason='',corrected?:string){
  if(!selected||!canDecide||busy)return;
  setBusy(true);setError('');
  try{
   const latest=projectOf(await api.project(selected.project_id));
   const baseline=loadedRevisionRef.current;
   if(baseline&&baseline.projectId===selected.project_id&&latest.revision!==baseline.revision){
    throw new Error('De nouvelles informations ont changé le dossier. Rechargez les propositions avant de décider.');
   }
   await api.decide(selected.id,{decision:kind,expected_revision:latest.revision,...(reason?{reason}:{}),...(corrected?{corrected_value:corrected}:{})});
   setDecision('');await refresh();await load();
  }catch(failure){setError(failure instanceof Error?failure.message:'La décision n’a pas pu être enregistrée.');}
  finally{setBusy(false);}
 }
 const index=reviews.findIndex(item=>item.id===selected?.id);
 const project=state.projects.find(item=>item.id===selected?.project_id);
 const shade=(item:any)=>displayReviewValue(item.kind,item.value);
 const submitText=selected?.conflict_with?.length?'Remplacer la valeur précédente':'Confirmer';
 return <main className="content review-page">
  <div className="page-heading"><div><h1>{loading?'Informations à vérifier':reviews.length+' '+(reviews.length===1?'information à vérifier':'informations à vérifier')}</h1>
   <p>{canDecide?'Relisez la source et comparez les valeurs avant de rendre une décision.':'Consultez les propositions et leur source pour comprendre les changements du dossier.'}</p>
  </div></div>
  {loading&&<p role="status">Chargement des informations…</p>}
  {error&&<div className="form-error" role="alert">{error}<Button variant="link" onClick={()=>void load()}>Réessayer</Button></div>}
  {!loading&&!selected&&!error&&<div className="empty"><Check/><h2>Aucune proposition en attente</h2></div>}
  {selected&&project&&!loading&&<div className="review-columns review-workspace">
   <nav className="review-proposals" aria-label="Propositions">
    {reviews.map(item=><button type="button" key={item.id} disabled={busy} aria-pressed={item.id===selected.id} className={item.id===selected.id?'selected':''} onClick={()=>{setSelected(item);setError('');}}>
     <span><strong>{reviewTitle(item.field)}</strong><small>{[item.project_name,item.source?.received_at?formatDate(item.source.received_at,'',true):''].filter(Boolean).join(' · ')}</small></span>
     {item.id===selected.id&&<Check size={16} aria-hidden="true"/>}
    </button>)}
   </nav>
   <section className="proposal review-detail">
    <header className="review-detail-heading">
     <div><a className="review-project" href={'#/chantiers/'+encodeURIComponent(project.ref||project.id)}>{project.ref?project.ref+' · ':''}{project.title}</a><h2>{reviewTitle(selected.field)}</h2></div>
     <div className="review-steppers" aria-label="Parcourir les propositions">
      <Button variant="outline" type="button" size="icon" aria-label="Proposition précédente" disabled={busy||index<=0} onClick={()=>setSelected(reviews[index-1])}><ChevronLeft size={16}/></Button>
      <span aria-live="polite">{index+1} sur {reviews.length}</span>
      <Button variant="outline" type="button" size="icon" aria-label="Proposition suivante" disabled={busy||index>=reviews.length-1} onClick={()=>setSelected(reviews[index+1])}><ChevronRight size={16}/></Button>
     </div>
    </header>
    <dl className="review-values">
     {selected.previous_values?.length>0&&<div><dt>{selected.kind==='date'?'Confirmée':'Valeur précédente'}</dt>{selected.previous_values.map((previous:any)=><dd key={previous.id}>{shade(previous)}</dd>)}</div>}
     <div className="review-new-value"><dt>{selected.kind==='date'?'Proposée':'Valeur proposée'}</dt><dd>{shade(selected)}</dd></div>
    </dl>
    <div className="review-evidence">
     {(selected.source?.sender||selected.source?.received_at)&&<p className="review-origin">{[selected.source.sender,formatDate(selected.source.received_at,'',true)].filter(Boolean).join(' · ')}</p>}
     {selected.evidence?.[0]?.quote&&<blockquote>{selected.evidence[0].quote}</blockquote>}
     {selected.source_id&&<Button variant="outline" size="sm" onClick={event=>setSource({id:selected.source_id,focus:event.currentTarget})}><Mail size={15} aria-hidden="true"/>Ouvrir le message source</Button>}
    </div>
    {canDecide&&<div className="proposal-actions"><Button disabled={busy} onClick={()=>selected.conflict_with?.length?setDecision('replace'):void decide('accept')}><Check/>{submitText}</Button><Button variant="outline" disabled={busy} onClick={()=>setDecision('correct')}>Corriger</Button><Button variant="ghost" disabled={busy} onClick={()=>setDecision('reject')}>Écarter</Button></div>}
   </section>
  </div>}
  <Dialog open={Boolean(decision)} onOpenChange={open=>{if(!open)setDecision('');}}>
   <DialogContent>
    <DialogTitle>{decision==='correct'?'Corriger la proposition':decision==='replace'?'Confirmer le remplacement':'Écarter la proposition'}</DialogTitle>
    <DialogDescription>Le motif reste associé à votre décision et à la source.</DialogDescription>
    <form className="form-stack" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);void decide(decision==='correct'?'accept':decision,String(data.get('reason')),decision==='correct'?String(data.get('corrected')):undefined);}}>
     {decision==='correct'&&<label>Valeur retenue<textarea name="corrected" required defaultValue={valueText(selected?.value)}/></label>}
     <label>Motif<textarea name="reason" required maxLength={2000}/></label><Button type="submit" disabled={busy}>Enregistrer la décision</Button>
    </form>
   </DialogContent>
  </Dialog>
  <SourcePreview api={api} sourceId={source?.id||null} onClose={()=>setSource(null)} returnFocus={source?.focus||null}/>
 </main>;
}

/** Compatibility only: summaries are opened from their owning project. */
export function LegacySummaryRedirect({id}:{id?:string}){
 const {api,state,session}=useWorkspace();
 const identity=workspaceIdentity(session),projectScope=JSON.stringify(state.projects.map(project=>project.id).sort());
 useEffect(()=>{let active=true;void resolveSummaryDestination(api,id,JSON.parse(projectScope)).then(destination=>{if(active)window.location.replace(destination);});return()=>{active=false;};},[api,id,identity,projectScope]);
 return <main className="content"><p role="status">Ouverture du chantier…</p><a href="#/">Tous les chantiers</a></main>;
}
