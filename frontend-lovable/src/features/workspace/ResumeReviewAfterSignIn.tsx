import {useEffect} from 'react';
import {useLocation} from '@tanstack/react-router';
import {useWorkspace} from './context';
import {consumeReviewReturn} from './auth-portal-model.mjs';
import {authPresentation} from './pro-auth-client.mjs';

const isHome=()=>window.location.hash==='#/'||window.location.hash==='';

export function ResumeReviewAfterSignIn(){
 const {session,bootstrap}=useWorkspace();
 const path=useLocation({select:location=>location.pathname});
 const canResumeReview=session?.authenticated===true
  &&session?.auth_required===true
  &&authPresentation(session).method==='oidc'
  &&bootstrap?.access?.signature_workflow===true;
 useEffect(()=>{
  if(!canResumeReview||path!=='/'||!isHome())return;
  const target=consumeReviewReturn();
  if(target)window.location.replace(target);
 },[path,canResumeReview]);
 return null;
}
