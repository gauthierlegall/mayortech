import {useEffect} from 'react';
import {useLocation} from '@tanstack/react-router';
import {useWorkspace} from './context';
import {consumeReviewReturn,pendingReviewReturn} from './auth-portal-model.mjs';
import {authPresentation} from './pro-auth-client.mjs';

const isHome=()=>window.location.hash==='#/'||window.location.hash==='';

export function FirstConnectionGuide(){
 const {api,session,bootstrap}=useWorkspace();
 const path=useLocation({select:location=>location.pathname});
 const canResumeReview=session?.authenticated===true
  &&session?.auth_required===true
  &&authPresentation(session).method==='oidc'
  &&bootstrap?.access?.signature_workflow===true;
 useEffect(()=>{if(!session?.auth_required)return;let active=true;api.onboarding().then((value:any)=>{if(active&&!value.completed&&!value.dismissed&&!location.hash.startsWith('#/connexion'))location.replace('#/connexion');}).catch(()=>{});return()=>{active=false;};},[api,session?.auth_required]);
 useEffect(()=>{
  if(!canResumeReview||path!=='/'||!isHome()||!pendingReviewReturn())return;
  let active=true;
  void api.onboarding().then((progress:{completed?:boolean;dismissed?:boolean})=>{
   if(!active||!isHome()||(progress.completed!==true&&progress.dismissed!==true))return;
   const target=consumeReviewReturn();
   if(target)window.location.replace(target);
  }).catch(()=>{});
  return()=>{active=false;};
 },[api,path,canResumeReview]);
 return null;
}
