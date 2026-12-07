import {useLocation} from '@tanstack/react-router';
import {useEffect,useState} from 'react';
import {ChevronDown,FilePlus2} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {useWorkspace} from '../workspace/context';
import {getCommissionConfig} from '../workspace/commissionConfig';
import {CircuitDraftEditor,hasCircuitDraft} from './designer/CircuitDraftEditor';
import {MayorWorkflowDesigner} from './designer/MayorWorkflowDesigner';
import {PixelFlowCanvas} from './pixelflow/PixelFlowCanvas';
import {MayorValidationInbox} from './validation/MayorValidationInbox';
import {MayorValidationLaunchModal} from './validation/MayorValidationLaunchModal';
import type {ValidationDossier} from './validation/validationData';
import {useValidationDossiers} from './validation/validationStore';
import {workflowSection,workflowSections} from './workflow-navigation.mjs';
import {canDraftPublicWorkflow,workflowPresentation} from './workflow-presentation.mjs';
import './workflow-workspace.css';

export type MayorFlowMainTab = 'validation' | 'suivi' | 'concepteur';

function workflowLink(section:MayorFlowMainTab,query?:{dossier?:string;draft?:boolean}) {
  const path=workflowSections.find(item=>item.id===section)!.path;
  const params=new URLSearchParams();
  if(query?.dossier)params.set('dossier',query.dossier);
  if(query?.draft)params.set('draft','1');
  return '#'+path+(params.size?'?'+params.toString():'');
}

export function MayorFlowView() {
  const {session,bootstrap,activeCommissionId}=useWorkspace();
  const presentation=workflowPresentation(session,bootstrap?.access);
  if(presentation==='unavailable') {
    return <main className="content workflow-unavailable">
      <h1>Circuits</h1>
      <p>Le Concepteur et l’exécution des circuits sont réservés à l’environnement de recette. La démo publique permet de préparer et d’essayer un circuit.</p>
      <div>
        <Button asChild><a href="https://mandat-ia.com/demo.html#/concepteur">Ouvrir le Concepteur public</a></Button>
        <Button asChild variant="outline"><a href="#/dossiers">Retour aux dossiers</a></Button>
      </div>
    </main>;
  }
  return <WorkflowExamples canSimulate={presentation==='simulation'} canDraft={canDraftPublicWorkflow(session,activeCommissionId)}/>;
}

function PublicDesigner({canDraft,open,caseId}:{canDraft:boolean;open:boolean;caseId:string}) {
  if(canDraft&&open)return <div className="workflow-designer-page workflow-draft-page"><CircuitDraftEditor onBack={()=>{window.location.hash=workflowLink('concepteur');}}/></div>;
  const resume=canDraft&&hasCircuitDraft();
  return <main className="workflow-designer-page">
    <header className="workflow-designer-heading">
      <div><h1>Concepteur</h1><p>{canDraft?'Préparez un circuit de travail et essayez ses étapes.':'Consultez des modèles de circuits.'}</p></div>
      {canDraft&&<Button asChild><a href={workflowLink('concepteur',{draft:true})}><FilePlus2 size={17} aria-hidden="true"/>{resume?'Reprendre le brouillon':'Créer un circuit'}</a></Button>}
    </header>
    <details className="workflow-example-models" open={!canDraft}>
      <summary><ChevronDown size={17} aria-hidden="true"/>Modèles de circuit</summary>
      <div className="workflow-model-preview"><MayorWorkflowDesigner canEdit={false} onLaunchSimulation={()=>{window.location.hash=workflowLink('suivi',{dossier:caseId});}}/></div>
    </details>
  </main>;
}

function WorkflowExamples({canSimulate,canDraft}:{canSimulate:boolean;canDraft:boolean}) {
  const location=useLocation();
  const {activeCommissionId}=useWorkspace();
  const {dossiers,updateDossier,addDossier}=useValidationDossiers();
  const params=new URLSearchParams(location.searchStr);
  const activeTab=workflowSection(location.pathname,location.searchStr)??'validation';
  const commission=getCommissionConfig(activeCommissionId);
  const visibleDossiers=dossiers.filter(dossier=>commission.allowedDossierIds.includes(dossier.id)
    || (canSimulate&&dossier.commissionId===activeCommissionId&&dossier.id.startsWith('SIM-')));
  const requested=params.get('dossier');
  const requestedDossier=visibleDossiers.find(dossier=>dossier.id===requested);
  const dossierId=requestedDossier?.id??visibleDossiers[0]?.id??'';
  const launchRequested=canSimulate&&params.get('launch')==='1';
  const [launchOpen,setLaunchOpen]=useState(launchRequested);

  useEffect(()=>{
    if(launchRequested)setLaunchOpen(true);
    const launch=()=>{if(canSimulate)setLaunchOpen(true);};
    window.addEventListener('mandat:open-validation-launch',launch);
    return ()=>window.removeEventListener('mandat:open-validation-launch',launch);
  },[canSimulate,launchRequested]);

  function openSection(section:MayorFlowMainTab,selected=dossierId) {
    window.location.hash=workflowLink(section,section==='concepteur'?undefined:{dossier:selected});
  }
  function launch(newDossier:ValidationDossier) {
    if(!canSimulate)return;
    addDossier({...newDossier,commissionId:activeCommissionId});
    setLaunchOpen(false);
    openSection('validation',newDossier.id);
    toast.info('Circuit ajouté à la recette locale.');
  }

  if(activeTab!=='concepteur'&&requested&&!requestedDossier) {
    return <main className="content workflow-unavailable">
      <h1>Circuit indisponible pour ce profil</h1>
      <p>Changez de personne ou ouvrez la liste des circuits de ce profil.</p>
      <div><Button asChild><a href={workflowLink(activeTab)}>Voir les circuits de ce profil</a></Button></div>
    </main>;
  }

  const Surface = activeTab === 'concepteur' ? 'div' : 'main';
  return <Surface className="workflow-surface">
    {activeTab==='validation'&&<MayorValidationInbox
      dossiers={visibleDossiers} initialDossierId={dossierId}
      onUpdateDossier={updated=>updateDossier(updated.id,updated)}
      onViewBpmn={selected=>openSection('suivi',selected)}/>}
    {activeTab==='suivi'&&<PixelFlowCanvas
      dossiers={visibleDossiers} selectedDossierId={dossierId||undefined}
      onSelectDossierId={selected=>openSection('suivi',selected)}
      onOpenValidation={selected=>openSection('validation',selected)}/>}
    {activeTab==='concepteur'&&(canSimulate
      ?<main className="workflow-designer-page"><MayorWorkflowDesigner canEdit onLaunchSimulation={()=>openSection('suivi')}/></main>
      :<PublicDesigner canDraft={canDraft} open={params.get('draft')==='1'} caseId={dossierId}/>)}
    {canSimulate&&launchOpen&&<MayorValidationLaunchModal isOpen onClose={()=>setLaunchOpen(false)} onLaunch={launch}/>}
  </Surface>;
}
