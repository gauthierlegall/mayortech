import {useEffect,useRef,useState,type FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight,ArrowLeft,RefreshCw} from 'lucide-react';
import {MandatMonogram} from './components/MandatMonogram';
import {beginProfessionalLogin,PRO_AUTH_ERROR,PRO_AUTH_REAUTHENTICATE} from './features/workspace/pro-auth-client.mjs';
import {portalMode,portalCapabilities,portalDestination,legacyDemoDestination,validLoginEmail,privateEntry} from './features/workspace/auth-portal-model.mjs';
import '@fontsource-variable/dm-sans';
import '@fontsource/source-serif-4';
import './auth.css';

const mode=portalMode(window.location.pathname) as 'login'|'signup'|'recovery';
const copy={
 login:{
  title:'Connexion',
  description:'Accédez à votre espace municipal sécurisé.',
  help:'Saisissez votre adresse professionnelle pour ouvrir la session.',
  button:'Se connecter',
  pending:'Connexion…',
 },
 signup:{
  title:'Créer un compte',
  description:'Rejoignez l’espace de votre collectivité.',
  help:'Confirmez votre adresse professionnelle avec le lien reçu par email.',
  button:'Créer mon compte',
  pending:'Inscription…',
 },
 recovery:{
  title:'Récupérer mon accès',
  description:'Indiquez votre adresse pour réinitialiser votre mot de passe.',
  help:'Un lien de réinitialisation vous sera envoyé.',
  button:'Envoyer le lien',
  pending:'Envoi…',
 },
};
const current=copy[mode];

async function request(path:string,body?:unknown){
 const response=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{Accept:'application/json'}:{Accept:'application/json','Content-Type':'application/json','X-Requested-With':'Travaux'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Le service de connexion ne répond pas. Réessayez dans un instant.');
 return response.json();
}

function AuthPortal(){
 const [capabilities,setCapabilities]=useState<ReturnType<typeof portalCapabilities>|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[email,setEmail]=useState(''),[error,setError]=useState(''),[status,setStatus]=useState('');
 const [privateHref,setPrivateHref]=useState<string|null>(null);
 const inFlight=useRef(false),mounted=useRef(true);

 async function load(){
  setLoading(true);setError('');
  try{
   const options=await request('/api/v1/auth/options');if(!mounted.current)return;
   const view=portalCapabilities(options);setCapabilities(view);setPrivateHref(privateEntry(options,mode));
   if(!view.demo){const session=await request('/api/v1/session');if(!mounted.current)return;const destination=portalDestination(session);if(destination){location.replace(destination);return;}}
  }catch{if(mounted.current)setError('Le service de connexion est inaccessible. Vérifiez votre réseau puis réessayez.');}
  finally{if(mounted.current)setLoading(false);}
 }

 useEffect(()=>{
  mounted.current=true;
  const oldDemo=legacyDemoDestination(location.pathname,location.hash);
  if(oldDemo){location.replace(oldDemo);return;}
  const marker=new URLSearchParams(location.search).get('auth');
  const legacyMarker=location.hash.startsWith('#/connexion?')?new URLSearchParams(location.hash.split('?')[1]).get('auth'):null;
  if(marker==='failed'||legacyMarker==='failed')setStatus('La connexion n’a pas abouti. Réessayez avec votre compte personnel.');
  if(marker==='pending'||legacyMarker==='pending')setStatus('Votre demande d’accès attend la validation de l’administrateur.');
  if(marker==='reauthenticate')setStatus(PRO_AUTH_REAUTHENTICATE);
  if(location.search||location.hash)history.replaceState(null,'',location.pathname);
  void load();return()=>{mounted.current=false;};
 },[]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(inFlight.current||!capabilities?.[mode])return;
  const hint=email.trim();if(!validLoginEmail(hint)){setError('Saisissez une adresse email complète, par exemple prenom@collectivite.fr.');return;}
  inFlight.current=true;setBusy(true);setError('');setStatus('');
  try{await beginProfessionalLogin({authStart:(payload:unknown)=>request('/api/v1/auth/start',payload)},(url:string)=>location.assign(url),mode,hint);}
  catch{if(mounted.current){setError(PRO_AUTH_ERROR);setBusy(false);}inFlight.current=false;}
 }

 const available=capabilities?.[mode]===true;
 const privateOrigin=privateHref?new URL(privateHref).origin:null;
 const signupHref=capabilities?.signup?'/inscription.html':privateOrigin?new URL('/inscription.html',privateOrigin).href:null;

 return <div className="min-h-screen bg-[#F4F1EA] flex flex-col justify-between items-center py-10 px-4 font-sans text-[#171614]">
  <div className="w-full max-w-[420px] flex flex-col items-center my-auto">
   {/* Brand Minimaliste & Éditorial */}
   <div className="flex flex-col items-center mb-8 text-center">
    <div className="flex items-center gap-2.5 mb-2">
     <MandatMonogram size={32}/>
     <span className="font-serif font-medium text-2xl tracking-tight text-[#171614]">Mandat<span className="text-[#16379E]">.</span></span>
    </div>
    <p className="text-xs text-[#706B62] font-medium tracking-wide">Espace de travail des collectivités</p>
   </div>

   {/* Surface papier vergé contemporaine */}
   <div className="w-full bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-6 sm:p-8">
    {mode!=='login'&&<a href="/connexion.html" className="inline-flex items-center gap-1.5 text-xs text-[#16379E] hover:underline mb-4"><ArrowLeft size={14}/>Retour à la connexion</a>}
    <h1 className="font-serif text-2xl font-normal tracking-tight text-[#171614] mb-1.5">{current.title}</h1>
    <p className="text-xs text-[#4D4942] mb-6 leading-relaxed">{privateOrigin&&mode==='login'?'La connexion continue sur '+new URL(privateOrigin).hostname+'.':current.description}</p>

    {status&&<p className="text-xs text-[#16379E] bg-[#EEF1FA] border border-[#DDD7CB] rounded-[2px] p-3 mb-4" role="status">{status}</p>}
    {error&&<p className="text-xs text-[#A62A22] bg-[#FAF0EE] border border-[#DDD7CB] rounded-[2px] p-3 mb-4" role="alert">{error}</p>}

    {loading ? (
     <p className="text-xs text-[#706B62] py-4 text-center" role="status">Vérification du service de connexion…</p>
    ) : available ? (
     <form className="space-y-4" onSubmit={event=>void submit(event)} aria-busy={busy}>
      <div>
       <label htmlFor="account-email" className="block text-xs font-medium text-[#4D4942] mb-1.5">Adresse email professionnelle</label>
       <input id="account-email" name="email" type="email" autoComplete="username" inputMode="email" maxLength={254} required value={email} onChange={event=>setEmail(event.target.value)} placeholder="prenom.nom@collectivite.fr" disabled={busy} className="w-full text-xs px-3.5 py-2.5 rounded-[2px] border border-[#DDD7CB] bg-[#FCFBF8] focus:outline-none focus:border-[#16379E] text-[#171614] placeholder:text-[#706B62] transition-colors"/>
      </div>
      <button className="w-full py-2.5 px-4 rounded-[4px] bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer" style={{ color: "#FCFBF8" }} type="submit" disabled={busy}>
       {busy?current.pending:current.button}<ArrowRight size={15}/>
      </button>
      {mode==='login'&&capabilities?.recovery&&<div className="text-center pt-2"><a className="text-xs text-[#706B62] hover:text-[#171614] transition-colors" href="/mot-de-passe-oublie.html">Mot de passe oublié ?</a></div>}
     </form>
    ) : privateHref ? (
     <div className="space-y-3">
      <a className="auth-private-link w-full py-2.5 px-4 rounded-[4px] text-xs font-medium flex items-center justify-center gap-2 transition-colors" href={privateHref}>
       {mode==='login'?'Ouvrir mon espace privé':current.button}<ArrowRight size={15}/>
      </a>
      {mode==='login'&&privateOrigin&&<div className="space-y-2 text-center text-xs text-[#4D4942]">
       <p>Si une vérification en deux étapes vous est demandée, ouvrez votre application d’authentification.</p>
       <a className="auth-text-link" href={new URL('/mot-de-passe-oublie.html',privateOrigin).href}>Mot de passe oublié ?</a>
      </div>}
     </div>
    ) : (
     <div className="space-y-4 text-center">
      <div className="p-3 bg-[#F4F1EA] border border-[#DDD7CB] rounded-[2px] text-xs text-[#4D4942]">
       <p className="font-semibold text-[#171614] mb-1">Authentification professionnelle en cours d'activation</p>
       <p className="text-[11px] text-[#706B62]">Vous pouvez explorer l'ensemble des modules en mode démonstration souveraine.</p>
      </div>

      <a
       href="/demo.html#/"
       className="w-full py-2.5 px-4 rounded-[4px] bg-[#171614] hover:bg-[#2B2925] text-[#FCFBF8] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer" style={{ color: "#FCFBF8" }}
      >
       <span>Explorer la démonstration</span>
       <ArrowRight size={15}/>
      </a>

      <button
       type="button"
       onClick={()=>void load()}
       className="w-full py-2 px-4 rounded-[4px] border border-[#DDD7CB] hover:border-[#BFB7A8] bg-transparent hover:bg-[#ECE7DC] text-[#171614] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
       <RefreshCw size={13}/><span>Vérifier à nouveau</span>
      </button>
     </div>
    )}

    {!loading&&mode==='login'&&signupHref&&(
     <p className="mt-4 text-center text-xs text-[#4D4942]"><a className="auth-text-link" href={signupHref}>Créer un compte</a></p>
    )}

    {(available||privateHref)&&mode==='login' && (
     <>
      <div className="relative my-6">
       <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-[#DDD7CB]"></div></div>
       <div className="relative flex justify-center text-xs"><span className="bg-[#FCFBF8] px-2 text-[#706B62]">ou</span></div>
      </div>

      <a
       href="/demo.html#/"
       className="w-full py-2.5 px-4 rounded-[4px] border border-[#DDD7CB] hover:border-[#BFB7A8] bg-[#FCFBF8] hover:bg-[#ECE7DC] text-[#171614] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
       <span>Explorer la démonstration</span>
       <ArrowRight size={15} className="text-[#706B62]"/>
      </a>
      <p className="mt-2 text-center text-xs text-[#706B62]">Explorez les dossiers de la commune fictive de Keravel-sur-Rive.</p>
     </>
    )}
   </div>
  </div>

  {/* Pied de page discret unique */}
  <footer className="mt-8 text-center text-xs text-[#706B62]">
   {privateOrigin&&<><a href="/fonctionnalites" className="auth-text-link">Présentation de Mandat</a><span aria-hidden="true"> · </span></>}
   <a href="/confidentialite.html" className="hover:text-[#171614] transition-colors">Confidentialité et droits au titre du RGPD européen</a>
  </footer>
 </div>;
}
createRoot(document.getElementById('auth-root')!).render(<AuthPortal/>);
