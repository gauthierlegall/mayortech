/** A navigation preference only. Every resource remains authorized by the server. */
export function authorizedCommissions(bootstrap){
 const seen=new Set();
 return (Array.isArray(bootstrap?.commissions)?bootstrap.commissions:[]).filter(item=>{
  if(!item||typeof item.id!=='string'||!item.id||seen.has(item.id)||item.active===false||item.can_read!==true||item.capabilities?.can_read===false)return false;
  seen.add(item.id);return true;
 });
}

export function workProfilePreferenceKey(session){
 if(session?.authenticated!==true||session?.public_demo===true||session?.organization_required===true)return null;
 const tenant=session?.actor?.tenant_id,actor=session?.actor?.actor_id;
 if(typeof tenant!=='string'||!tenant||typeof actor!=='string'||!actor)return null;
 return 'travaux:work-profile:'+JSON.stringify([tenant,actor,typeof session?.account?.id==='string'?session.account.id:null]);
}

export function demoPeople(session,bootstrap){
 if(session?.public_demo!==true||!Array.isArray(bootstrap?.demo_profiles))return [];
 return bootstrap.demo_profiles.filter(person=>
  [person?.id,person?.name,person?.title,person?.node_id].every(value=>typeof value==='string'&&value.trim()));
}

export function demoProfilePreferenceKey(session){
 return session?.public_demo===true?'travaux:demo-person':null;
}

export function resolveDemoProfile(session,bootstrap,saved){
 if(!demoProfilePreferenceKey(session))return null;
 const people=demoPeople(session,bootstrap);
 return people.some(person=>person.id===saved)?saved:'all';
}

export function resolveWorkProfile(session,bootstrap,saved,hasProjects=false){
 if(!workProfilePreferenceKey(session))return {status:'inactive',commissionId:'all',changed:false};
 const choices=authorizedCommissions(bootstrap);
 if(typeof saved==='string'&&(choices.some(item=>item.id===saved)||(saved==='all'&&(choices.length>0||hasProjects))||saved==='elu-maire'))return {status:'ready',commissionId:saved,changed:false};
 if(choices.length===0){
  return hasProjects?{status:'ready',commissionId:'all',changed:typeof saved==='string'&&saved!=='all'}:{status:'unavailable',commissionId:'all',changed:false};
 }
 if(choices.length===1)return {status:'ready',commissionId:choices[0].id,changed:typeof saved==='string'&&saved!==choices[0].id};
 if(typeof saved==='string'&&saved!=='')return {status:'ready',commissionId:choices[0].id,changed:true};
 return {status:'choose',commissionId:null,changed:false};
}

export function commissionRequestFilter(bootstrap,commissionId){
 return commissionId!=='all'&&commissionId!=='elu-maire'&&authorizedCommissions(bootstrap).some(item=>item.id===commissionId)?{commission_id:commissionId}:{};
}

function canSelect(snapshot,id){
 if(snapshot.session?.public_demo===true)return demoPeople(snapshot.session,snapshot.bootstrap).some(person=>person.id===id);
 return id==='all'||id==='elu-maire'||authorizedCommissions(snapshot.bootstrap).some(item=>item.id===id);
}

export async function changeWorkProfile({commissionId,snapshot,preserve,prepare,commit}){
 const initial=snapshot();
 if(!canSelect(initial,commissionId))throw Error('Ce profil de travail n’est plus accessible. Actualisez vos accès.');
 function verifyCurrent(){
  const current=snapshot();
  if(initial.identity!==current.identity)throw Error('Le compte actif a changé. Choisissez un profil dans son espace.');
  if(!canSelect(current,commissionId))throw Error('Ce profil de travail n’est plus accessible. Actualisez vos accès.');
 }
 await preserve();
 verifyCurrent();
 if(prepare){
  await prepare(commissionId);
  verifyCurrent();
 }
 commit(commissionId);
}
