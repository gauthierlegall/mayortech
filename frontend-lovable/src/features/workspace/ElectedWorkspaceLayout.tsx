import {useState,type ReactNode} from 'react';
import {ArrowRight,CalendarDays,ChartNoAxesGantt,ClipboardList,HardHat,Network} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {MandatMonogram} from '@/components/MandatMonogram';
import {OutlookLink} from './OutlookLink';
import type {Project} from './model';

interface ElectedWorkspaceLayoutProps{
 activeCommissionId:string;
 onChangeProfile:(id:string)=>Promise<void>;
 commissions:{id:string;name:string}[];
 projects:Project[];
 organizationName:string;
 profileName:string;
 personControl?:ReactNode;
 profileError:string;
 profileStatus:string;
 showPlanning:boolean;
}

export function ElectedWorkspaceLayout({
 activeCommissionId,onChangeProfile,commissions,projects,organizationName,profileName,personControl,profileError,profileStatus,showPlanning,
}:ElectedWorkspaceLayoutProps){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const destinations=[
  {href:'#/workflows',title:'Circuits de validation',description:'Consultez les exemples et leurs étapes.',icon:ClipboardList},
  {href:'#/seances',title:'Séances du conseil',description:'Ordre du jour et dossiers de séance.',icon:CalendarDays},
  {href:'#/dossiers',title:'Dossiers communaux',description:'Suivez les projets et leurs échéances.',icon:HardHat},
  ...(showPlanning?[{href:'#/planning?view=gantt',title:'Planning des chantiers',description:'Visualisez les périodes et les échéances.',icon:ChartNoAxesGantt}]:[]),
  ...(personControl?[{href:'#/organigramme',title:'Organigramme',description:'Élus, commissions et services municipaux.',icon:Network}]:[]),
 ];
 return <div className="min-h-screen bg-[#F7F7F5] text-[#171614]">
  <header className="border-b border-[#DDD7CB] bg-[#FCFBF8]">
   <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 p-4 sm:px-8">
    <a href="#/" className="flex items-center gap-2 font-semibold"><MandatMonogram size={30}/>Mandat</a>
    {personControl||<label className="flex items-center gap-2 text-sm">Profil de travail
     <select className="rounded border border-[#DDD7CB] bg-white p-2" value={activeCommissionId} disabled={busy} onChange={async event=>{
      setBusy(true);setError('');
      try{await onChangeProfile(event.target.value);}
      catch(cause){setError(cause instanceof Error?cause.message:'Impossible de changer de profil.');}
      finally{setBusy(false);}
     }}>
      {commissions.map(commission=><option key={commission.id} value={commission.id}>{commission.name}</option>)}
     </select>
    </label>}
   </div>
  </header>
  <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl p-4 sm:p-8">
   <div className="page-heading">
    <div><p>{organizationName}</p><h1>Espace élu</h1><p>{profileName}</p></div>
    <OutlookLink variant="outline"/>
   </div>
   {(profileError||error)&&<p role="alert">{profileError||error}</p>}
   {profileStatus&&<p className="work-profile-notice" role="status">{profileStatus}</p>}
   <nav aria-label="Vues de l’espace élu" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    {destinations.map(({href,title,description,icon:Icon})=><a key={href} href={href} className="rounded border border-[#DDD7CB] bg-[#FCFBF8] p-4 hover:bg-white">
     <div className="flex items-center justify-between"><Icon size={20} aria-hidden="true"/><ArrowRight size={16} aria-hidden="true"/></div>
     <h2 className="mt-3 text-base font-semibold">{title}</h2><p className="mt-1 text-sm">{description}</p>
    </a>)}
   </nav>
   <section className="mt-8" aria-labelledby="elected-projects">
    <h2 id="elected-projects" className="text-lg font-semibold">Dossiers en cours</h2>
    <ul className="mt-3 divide-y divide-[#DDD7CB]">
     {projects.filter(project=>project.status==='En cours').slice(0,5).map(project=><li key={project.id}>
      <Button asChild variant="link"><a href={'#/chantiers/'+encodeURIComponent(project.id)}>{project.title}</a></Button>
     </li>)}
    </ul>
   </section>
  </main>
 </div>;
}

