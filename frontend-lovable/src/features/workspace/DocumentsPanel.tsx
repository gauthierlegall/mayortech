import {useEffect,useMemo,useRef,useState} from 'react';
import {FileText,Download,ExternalLink,Check,Mail,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
import {useWorkspace} from './context';
import {documentOf,projectOf,resultItems,type DocumentRecord,type ProjectRecord} from './ProjectPanels.types';
import {formatDate} from './model';
import {formatCatalogAmount,resolveDocumentCatalog,verifiedDocumentReview,type CatalogueDocument} from './document-catalog';
import {DocumentUpload} from './Documents';
import {DocumentSignatureCircuit} from './DocumentSignatureCircuit';
import './project-tracking.css';

const documentTypes:Record<string,string>={'application/pdf':'PDF','text/plain':'TXT','text/markdown':'Markdown','text/csv':'CSV','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'DOCX'};

/** The original Lovable document surface, backed by verified originals and decisions. */
export function DocumentsPanel({project,documents,reviewDocumentId,onDismissReview,onSource,onMail}:{
 project:ProjectRecord;
 documents:DocumentRecord[];
 reviewDocumentId:string|null;
 onDismissReview:()=>void;
 onSource:(id:string)=>void;
 onMail:(id:string)=>void;
}){
 const {api,refresh,session,bootstrap}=useWorkspace();
 const signatureEnabled=session?.authenticated===true&&session?.auth_required===true&&session?.public_demo!==true&&bootstrap?.access?.signature_workflow===true;
 const [currentProject,setCurrentProject]=useState(project),[files,setFiles]=useState(documents),[reviews,setReviews]=useState<unknown[]>([]),[reviewRevision,setReviewRevision]=useState<number|null>(null);
 const [selected,setSelected]=useState<string|null>(null),[confirmReview,setConfirmReview]=useState<{item:CatalogueDocument;decision:'approve'|'under_review'}|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState(''),[feedback,setFeedback]=useState(''),[retry,setRetry]=useState(0),[previewError,setPreviewError]=useState(false);
 const alive=useRef(true),epoch=useRef(0),opener=useRef<HTMLElement|null>(null),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;epoch.current++;};},[]);
 async function load(force=false){
  const token=++epoch.current;setLoading(true);setError('');
  try{
   if(typeof api.documentReviews!=='function')throw new Error('Les décisions documentaires ne sont pas disponibles. Les originaux restent consultables.');
   const decisions=await api.documentReviews(project.id);
   if(decisions?.project_id!==project.id||!Number.isSafeInteger(decisions.project_revision)||!Array.isArray(decisions.items))throw new Error('Les décisions reçues ne correspondent pas à ce dossier. Rechargez-le.');
   let detail=project,nextFiles=documents;
   if(force||decisions.project_revision!==project.revision){const values=await Promise.all([api.project(project.id),api.documents(project.id)]);detail=projectOf(values[0]);nextFiles=resultItems(values[1]).map(documentOf).filter(item=>item.kind!=='email'&&item.kind!=='eml');}
   if(!alive.current||token!==epoch.current)return;
   setCurrentProject(detail);setFiles(nextFiles);setReviews(decisions.items);setReviewRevision(decisions.project_revision);
  }catch(cause){if(alive.current&&token===epoch.current){setReviews([]);setReviewRevision(null);setError(cause instanceof Error?cause.message:'Les décisions n’ont pas pu être chargées. Réessayez.');}throw cause;}
  finally{if(alive.current&&token===epoch.current)setLoading(false);}
 }
 useEffect(()=>{setCurrentProject(project);setFiles(documents);setFeedback('');void load().catch(()=>{});},[project.id,project.revision,documents,api,retry]);
 const catalogue=useMemo(()=>resolveDocumentCatalog(currentProject,files),[currentProject,files]);
 const states=new Map(catalogue.items.map(item=>{const raw=reviews.find((row:any)=>row?.document_id===item.document.id);return [item.document.id,raw?verifiedDocumentReview(raw,currentProject,item.document):null] as const;}));
 const linkedDocument=signatureEnabled&&reviewDocumentId
  ? catalogue.items.find(({document})=>document.id===reviewDocumentId&&document.available&&document.media_type==='application/pdf')
  : undefined;
 const selectedDocument=catalogue.items.find(item=>(item.document.id||item.document.source_id)===selected)??linkedDocument??null;
 const closeDocument=()=>{setSelected(null);setPreviewError(false);if(linkedDocument)onDismissReview();};
 const findContent=(item:CatalogueDocument)=>currentProject.sources.find(source=>source.project_ids.includes(project.id)&&(source.id===item.document.preview_source_id||source.id===item.document.source_id));
 const title=(item:CatalogueDocument)=>findContent(item)?.subject||item.document.filename;
 const selectedText=selectedDocument?.document.text_available===true?findContent(selectedDocument)?.body||'':'';
 const open=(item:CatalogueDocument,button:HTMLElement)=>{opener.current=button;setPreviewError(false);setSelected(item.document.id||item.document.source_id);};
 const status=(item:CatalogueDocument)=>{const state=states.get(item.document.id);return state&&state.status!=='unknown'?state.statusLabel:item.verified?item.statusLabel:'';};
 const received=(item:CatalogueDocument)=>currentProject.sources.find(source=>source.id===item.mailSourceId)?.received_at||item.document.created_at;
 const sourceMail=(item:CatalogueDocument)=>item.mailSourceId?onMail(item.mailSourceId):onSource(item.document.preview_source_id||item.document.source_id);
 async function applyDecision(item:CatalogueDocument,decision:'approve'|'under_review'){
  const state=states.get(item.document.id);
  if(session?.public_demo===true||!item.document.id||!state?.canReview||!['unknown','under_review'].includes(state.status)||reviewRevision===null||busy||typeof api.reviewDocument!=='function')return;
  setBusy(item.document.id);setError('');setFeedback('');let recorded=false;
  try{
   const reason=decision==='approve'?'Validation explicite de ce document depuis la liste des pièces.':'Mise en examen explicite de ce document depuis la liste des pièces.';
   await api.reviewDocument(item.document.id,{decision,expected_project_revision:reviewRevision,reason});recorded=true;
   setConfirmReview(null);
   await load(true);if(alive.current)setFeedback(decision==='approve'?'Document validé. La décision et sa preuve sont conservées.':'Document placé en examen. La décision et sa preuve sont conservées.');
   await refresh();
  }catch(cause){if(alive.current)setError(recorded?'La décision a été enregistrée, mais le dossier n’a pas pu être rechargé. Réessayez pour consulter son état actuel.':cause instanceof Error?cause.message:'La décision n’a pas pu être enregistrée. Rechargez le dossier avant de réessayer.');}
  finally{if(recorded)window.dispatchEvent(new CustomEvent('travaux:document-decision',{detail:{projectId:project.id}}));if(alive.current)setBusy(null);}
 }
 return <section className="project-documents">
  <div className="section-heading"><h2 ref={heading} tabIndex={-1}>{files.length} {files.length===1?'document':'documents'}</h2></div>
  <DocumentUpload key={project.id} projectId={project.id} onUploaded={async()=>{await load(true);await refresh();}}/>
  {error&&<div className="source-callout" role="alert"><p>{error}</p><Button variant="link" onClick={()=>setRetry(value=>value+1)} disabled={loading||Boolean(busy)}><RefreshCw/>Recharger les décisions</Button></div>}
  {catalogue.warnings.length>0&&<p className="settings-note" role="status">Certaines métadonnées n’ont pas pu être vérifiées. Aucun montant ni numéro de version n’est déduit du nom des fichiers.</p>}
  {signatureEnabled&&reviewDocumentId&&!linkedDocument&&!loading&&<p className="source-callout" role="status">Ce document n’est pas disponible dans ce dossier.</p>}
  {feedback&&<p className="settings-feedback" role="status">{feedback}</p>}
  {catalogue.items.length>0&&<ul className="project-document-list">{catalogue.items.map((item,index)=>{const doc=item.document,state=states.get(doc.id),label=status(item),name=title(item);return <li key={doc.id||`${doc.source_id}:${index}`} className="project-document-card">
   <span className="project-document-icon" aria-hidden="true"><FileText/></span>
   <div className="project-document-id"><button type="button" onClick={event=>open(item,event.currentTarget)}>{name}</button>{name!==doc.filename&&<small>{doc.filename}</small>}
    <small>{[formatDate(received(item),'',true),documentTypes[doc.media_type],item.verified?`Version ${item.version}`:'',formatCatalogAmount(item.amount),label].filter(Boolean).join(' · ')}</small></div>
   <div className="project-document-tools">
    {(item.mailSourceId||doc.preview_source_id||doc.source_id)&&<Button variant="outline" size="sm" onClick={()=>sourceMail(item)}>{item.mailSourceId?<Mail/>:<FileText/>}{item.mailSourceId?'Message d’origine':'Lire la source'}</Button>}
    {doc.available&&doc.id&&<Button variant="outline" size="sm" asChild><a href={`/api/v1/documents/${encodeURIComponent(doc.id)}/download`} download><Download/>Télécharger<span className="sr-only"> {name}</span></a></Button>}
    {session?.public_demo!==true&&state?.status==='unknown'&&state.canReview&&typeof api.reviewDocument==='function'&&<Button variant="outline" size="sm" disabled={Boolean(busy)||loading||reviewRevision===null} onClick={()=>setConfirmReview({item,decision:'under_review'})}>{busy===doc.id?'Enregistrement…':'Mettre en examen'}</Button>}
    {session?.public_demo!==true&&(state?.status==='under_review'||state?.status==='unknown')&&state.canReview&&typeof api.reviewDocument==='function'&&<Button variant="outline" size="sm" disabled={Boolean(busy)||loading||reviewRevision===null} onClick={()=>setConfirmReview({item,decision:'approve'})}><Check/>{busy===doc.id?'Validation…':'Valider'}</Button>}
   </div>
  </li>;})}</ul>}
  {!files.length&&<p className="empty">Aucun document reçu pour ce chantier.</p>}
  <Dialog open={Boolean(selectedDocument)} onOpenChange={value=>{if(!value)closeDocument();}}>
   <DialogContent className="document-modal" onCloseAutoFocus={event=>{
    event.preventDefault();
    const target=opener.current?.isConnected?opener.current:heading.current;
    target?.focus({preventScroll:true});
    opener.current=null;
   }}>
    <DialogTitle>{selectedDocument?title(selectedDocument):''}{selectedDocument?.version?` · v${selectedDocument.version}`:''}</DialogTitle>
    <DialogDescription>{selectedDocument&&[status(selectedDocument),selectedDocument.document.available?'Original disponible':'Original indisponible'].filter(Boolean).join(' · ')}</DialogDescription>
    {selectedDocument&&<>
     {selectedDocument.document.available&&selectedDocument.document.id&&selectedDocument.document.media_type==='application/pdf'&&!previewError?<iframe title={`Aperçu de ${title(selectedDocument)}`} src={`/api/v1/documents/${encodeURIComponent(selectedDocument.document.id)}/preview`} onError={()=>setPreviewError(true)}/>:selectedText?<pre className="project-document-preview">{selectedText}</pre>:<p className="source-callout">{previewError?'L’aperçu n’a pas pu être chargé. Téléchargez l’original pour le consulter.':'Aucun aperçu intégré pour ce document.'}</p>}
     <div className="flex gap-2">
      {selectedDocument.document.available&&selectedDocument.document.id&&<>
       {selectedDocument.document.media_type==='application/pdf'&&<Button asChild><a href={`/api/v1/documents/${encodeURIComponent(selectedDocument.document.id)}/preview`} target="_blank" rel="noreferrer"><ExternalLink/>Ouvrir le PDF</a></Button>}
       <Button variant="outline" asChild><a href={`/api/v1/documents/${encodeURIComponent(selectedDocument.document.id)}/download`} download><Download/>Télécharger</a></Button>
      </>}
      <Button variant="ghost" onClick={()=>{closeDocument();sourceMail(selectedDocument);}}>{selectedDocument.mailSourceId?<Mail/>:<FileText/>}{selectedDocument.mailSourceId?'Message source':'Source du document'}</Button>
      {!selectedText&&selectedDocument.mailSourceId&&selectedDocument.document.text_available&&<Button variant="ghost" onClick={()=>{closeDocument();onSource(selectedDocument.document.preview_source_id||selectedDocument.document.source_id);}}>Lire l’extrait</Button>}
     </div>
     {signatureEnabled&&selectedDocument.document.available&&selectedDocument.document.media_type==='application/pdf'&&selectedDocument.document.id&&
      <DocumentSignatureCircuit key={selectedDocument.document.id} projectId={project.id} documentId={selectedDocument.document.id} sha256={selectedDocument.document.sha256}/>}
    </>}
   </DialogContent>
  </Dialog>
  <Dialog open={Boolean(confirmReview)} onOpenChange={open=>{if(!open&&!busy)setConfirmReview(null);}}>
   <DialogContent>
    <DialogTitle>{confirmReview?.decision==='approve'?'Valider ce document ?':'Placer ce document en examen ?'}</DialogTitle>
    <DialogDescription>{confirmReview?.decision==='approve'?'Votre décision sera conservée avec cet original. Les versions précédentes resteront consultables.':'Ce document sera marqué en cours d’examen pour le suivi du dossier.'}</DialogDescription>
    <DialogFooter>
     <Button variant="outline" disabled={Boolean(busy)} onClick={()=>setConfirmReview(null)}>Annuler</Button>
     <Button disabled={Boolean(busy)||!confirmReview} onClick={()=>{if(confirmReview)void applyDecision(confirmReview.item,confirmReview.decision);}}>
      {confirmReview?.decision==='approve'?(busy?'Validation…':'Confirmer la validation'):(busy?'Enregistrement…':'Confirmer la mise en examen')}
     </Button>
    </DialogFooter>
   </DialogContent>
  </Dialog>
 </section>;
}
