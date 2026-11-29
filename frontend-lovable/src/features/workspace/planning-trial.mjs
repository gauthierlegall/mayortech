import {scheduleOf,validDay} from './planning-model.mjs';

const key='mandat:planning-trial:v1';
const limit=500;
const validDate=value=>value===''||validDay(value);
const validPeriod=(start,due)=>validDate(start)&&validDate(due)&&(!start||!due||Boolean(scheduleOf({start,due})));
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=180;

export function isPlanningTrial(session,profile){
 return session?.authenticated===true&&session.public_demo===true&&session.actor?.tenant_id==='public-demo-mandat-ia'&&(profile==='commission-3'||profile==='all');
}

export function canTrialPlanProject(project){
 return project?.commission_id==='commission-3'&&(!project.specialization||project.specialization==='travaux');
}

export function loadTrialDates(storage){
 try{
  const raw=storage.getItem(key);
  if(!raw||raw.length>250000)return [];
  const value=JSON.parse(raw);
  if(!Array.isArray(value))return [];
  return value.slice(0,limit).filter(item=>item&&validId(item.id)&&validId(item.projectId)&&validPeriod(item.start,item.due)&&validPeriod(item.baseStart,item.baseDue));
 }catch{return [];}
}

const matches=(item,action)=>item.id===action.id&&item.projectId===action.projectId;
export function applyTrialDates(action,dates){
 const match=dates.find(item=>matches(item,action)&&item.baseStart===(action.start||'')&&item.baseDue===action.due);
 return match?{...action,start:match.start,due:match.due}:action;
}

export function saveTrialDates(storage,canonical,displayed,patch){
 const stored=loadTrialDates(storage);
 const current=applyTrialDates(canonical,stored);
 if(!matches(canonical,displayed)||current.fingerprint!==displayed.fingerprint||(current.start||'')!==(displayed.start||'')||current.due!==displayed.due)throw Error('Cette action a changé. Rouvrez-la pour afficher ses dates.');
 const start=patch.startDate??current.start??'',due=patch.dueDate??current.due;
 if(!validPeriod(start,due))throw Error('Renseignez une période valide.');
 const remaining=stored.filter(item=>!matches(item,canonical));
 const baseStart=canonical.start||'',baseDue=canonical.due;
 if(start!==baseStart||due!==baseDue){
  if(remaining.length>=limit)throw Error('Réinitialisez les dates d’essai de quelques chantiers avant de continuer.');
  remaining.push({id:canonical.id,projectId:canonical.projectId,start,due,baseStart,baseDue});
 }
 storage.setItem(key,JSON.stringify(remaining));
}

export function clearTrialDates(storage,projectIds){
 const dates=loadTrialDates(storage),remaining=dates.filter(item=>!projectIds.includes(item.projectId));
 if(remaining.length!==dates.length)storage.setItem(key,JSON.stringify(remaining));
}
