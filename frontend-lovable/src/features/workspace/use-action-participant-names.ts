import {useEffect,useState} from 'react';
import {actionParticipantNames} from './action-participants.mjs';

interface ParticipantApi {actionCollaborationParticipants?: (projectId:string)=>Promise<unknown>}

export function useActionParticipantNames(api:ParticipantApi,projectId:string,enabled:boolean):string[]{
 const [result,setResult]=useState<{projectId:string;names:string[]}|null>(null);
 useEffect(()=>{
  let active=true;
  setResult(null);
  if(enabled&&projectId&&api.actionCollaborationParticipants){
   void api.actionCollaborationParticipants(projectId).then(
    payload=>{if(active)setResult({projectId,names:actionParticipantNames(payload)});},
    ()=>{},
   );
  }
  return()=>{active=false;};
 },[api,projectId,enabled]);
 return enabled&&result?.projectId===projectId?result.names:[];
}
