import {useEffect,useRef,useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {MandatMonogram} from '@/components/MandatMonogram';
import {useWorkspace} from './context';
import {useOrganizationModules} from './organization-modules-context';
import {usesMunicipalExamples,workspaceOrganizationName} from './workspace-presentation.mjs';
import './work-profile.css';

const descriptions:Record<string,string>={
 'all':'Direction Générale des Services, pilotage transversal et coordination municipale.',
 'elu-maire':'Séances du conseil et dossiers soumis à l’élu.',
 'commission-1':'Dossiers, arbitrages financiers et échéances.',
 'commission-2':'Actions et dossiers enfance, jeunesse et action sociale.',
 'commission-3':'Urbanisme, suivi des travaux et carte du territoire.',
 'commission-4':'Agenda et dossiers culturels, sportifs et associatifs.',
};

const commissionModules:Record<string,string[]>={
 'commission-1':['finances_m57'],
 'commission-2':['enfance_ccas'],
 'commission-3':['urbanisme_ads','travaux_terrain'],
 'commission-4':['culture_associations','conseil_seances'],
};

export function WorkProfileChoice(){
 const {state,session,commissions,workProfile,setActiveCommissionId,refresh,api}=useWorkspace();
 const {hasModule,organization}=useOrganizationModules();
 const visibleCommissions=commissions.filter(c=>{
  const req=commissionModules[c.id];
  if(!req)return true;
  return req.some(modKey=>hasModule(modKey));
 });
 const baseList=visibleCommissions.length>0?visibleCommissions:commissions;
 const hasAll=baseList.some(c=>c.id==='all');
 const hasElu=baseList.some(c=>c.id==='elu-maire');
 const listToRender=[
  ...(!hasAll&&usesMunicipalExamples(session)?[{id:'all',name:'Direction Générale',can_edit:true}]:[]),
  ...(!hasElu&&usesMunicipalExamples(session)?[{id:'elu-maire',name:'Camille Rivel · Maire',can_edit:true}]:[]),
  ...baseList,
 ];
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 const inFlight=useRef(false);
 const publicDemo=session?.public_demo===true;
 useEffect(()=>{if(publicDemo)window.location.replace('#/');},[publicDemo]);

 async function selectProfile(id:string){
  if(inFlight.current)return;
  inFlight.current=true;setPending(true);setError('');
  try{
    await setActiveCommissionId(id);
    window.location.hash='/';
  }catch(cause){
    setError(cause instanceof Error?cause.message:'Le profil n’a pas pu être ouvert. Actualisez vos accès.');
    inFlight.current=false;
    setPending(false);
  }
 }

 if(publicDemo)return null;
 return (
  <main id="main-content" className="content work-profile-choice max-w-xl mx-auto py-12 px-6" aria-busy={pending}>
   <div className="bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-6 sm:p-8 shadow-[0_1px_3px_rgba(23,22,20,0.04)]">
    <div className="flex items-center gap-2.5 mb-2">
      <MandatMonogram size={28}/>
      <span className="font-serif font-medium text-xl tracking-tight text-[#171614]">Mandat<span className="text-[#16379E]">.</span></span>
    </div>
    <p className="text-[11px] font-mono uppercase tracking-wider text-[#706B62] mb-4">
      {workspaceOrganizationName(session,state.organization,organization).replace(/^Ville de /i, '')}
    </p>
    <h1 className="font-serif text-2xl sm:text-[28px] font-normal tracking-tight text-[#171614] mb-2">
      {workProfile.status==='unavailable'?'Vos accès aux commissions':'Choisir un profil de travail'}
    </h1>
    {workProfile.status==='unavailable'? (
     <>
      <p className="text-xs text-[#706B62] mb-6 leading-relaxed">
        Aucune commission ni aucun dossier ne vous est accessible pour le moment. Demandez à l’administrateur de votre organisation de vérifier vos accès.
      </p>
      <Button
        disabled={pending}
        onClick={()=>void refresh()}
        className="rounded-[4px] bg-[#171614] text-[#FCFBF8] hover:bg-[#2B2925] text-xs font-medium px-4 py-2"
      >
        {pending?'Actualisation…':'Actualiser mes accès'}
      </Button>
     </>
    ) : (
     <>
      <p className="text-xs text-[#706B62] mb-6 leading-relaxed">
        Sélectionnez votre espace d'intervention. Un seul clic suffit pour ouvrir votre environnement de travail.
      </p>
      <div className="space-y-2 mb-6">
       {listToRender.map(commission=>(
         <button
           key={commission.id}
           data-profile-id={commission.id}
           type="button"
           disabled={pending}
           onClick={()=>void selectProfile(commission.id)}
           className="w-full text-left p-3.5 rounded-[4px] border border-[#DDD7CB] bg-[#FCFBF8] hover:border-[#171614] hover:bg-[#ECE7DC] transition-colors flex items-center justify-between group cursor-pointer"
         >
           <div className="min-w-0 pr-4">
             <p className="font-serif text-sm font-normal text-[#171614]">{commission.name}</p>
             <p className="text-xs text-[#706B62] mt-0.5">{descriptions[commission.id]||'Dossiers et suivi de la commission.'}</p>
           </div>
           <ArrowRight size={15} className="text-[#706B62] group-hover:text-[#171614] group-hover:translate-x-0.5 transition-transform shrink-0"/>
         </button>
       ))}
      </div>
     </>
    )}
    {error&&<p className="text-xs text-[#B91C1C] mb-4" role="alert">{error}</p>}
    <div className="pt-4 border-t border-[#DDD7CB] flex items-center justify-between">
      <a href="#/" className="text-xs text-[#706B62] hover:text-[#171614] transition-colors">Ignorer et aller à l'accueil</a>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={()=>{if(inFlight.current)return;inFlight.current=true;setPending(true);void api.logout().then(()=>window.location.assign('/connexion.html')).catch(()=>{setError('La déconnexion n’a pas abouti. Réessayez.');inFlight.current=false;setPending(false);});}}
        className="text-xs text-[#706B62] hover:text-[#171614] hover:bg-[#ECE7DC] rounded-[4px]"
      >
        Se déconnecter
      </Button>
    </div>
   </div>
  </main>
 );
}
