import {cachedNativeActions,changeNativeAction,nativeAccessGuard,type NativeAction} from './native-actions';
import {applyTrialDates,clearTrialDates,loadTrialDates,saveTrialDates} from './planning-trial.mjs';

export {canTrialPlanProject,isPlanningTrial} from './planning-trial.mjs';
export const planningTrialEvent='mandat:planning-trial';
export const planningReadTimeoutMessage='Le serveur met trop de temps à répondre. Les dates disponibles restent affichées.';

type PlanningReadApi={project:(id:string,signal?:AbortSignal)=>Promise<unknown>;pages:(signal?:AbortSignal)=>Promise<unknown>};

export function startPlanningRead<T extends PlanningReadApi>(api:T){
 const controller=new AbortController();
 const signal=controller.signal;
 const timeout=window.setTimeout(()=>controller.abort(),10_000);
 const finish=()=>window.clearTimeout(timeout);
 return {
  api:{...api,project:(id:string)=>api.project(id,signal),pages:()=>api.pages(signal)},
  signal,
  cancel:()=>{finish();controller.abort();},
  finish,
 };
}

function trialDates(){
 try{return loadTrialDates(window.sessionStorage);}catch{return [];}
}

export function readPlanningActions(projectIds:string[],trial:boolean){
 const rows=cachedNativeActions(projectIds);
 if(!trial)return rows;
 const dates=trialDates();
 return rows.map(action=>applyTrialDates(action,dates));
}

export async function savePlanningAction(api:unknown,action:NativeAction,patch:Record<string,string|number>,trial:boolean){
 if(!trial){await changeNativeAction(api,action,patch);return;}
 nativeAccessGuard(action.projectId)();
 const canonical=cachedNativeActions([action.projectId]).find(row=>row.id===action.id);
 if(!canonical)throw Error('Cette action n’est plus disponible. Actualisez le planning.');
 try{saveTrialDates(window.sessionStorage,canonical,action,patch);}
 catch(error){if(error instanceof DOMException)throw Error('Cet onglet ne permet pas de conserver les dates d’essai.');throw error;}
 window.dispatchEvent(new Event(planningTrialEvent));
}

export function hasPlanningTrialChanges(projectIds:string[]){
 return trialDates().some(item=>projectIds.includes(item.projectId));
}

export function resetPlanningTrial(projectIds:string[]){
 try{clearTrialDates(window.sessionStorage,projectIds);}
 catch{throw Error('Les dates d’essai n’ont pas pu être réinitialisées dans cet onglet.');}
 window.dispatchEvent(new Event(planningTrialEvent));
}
