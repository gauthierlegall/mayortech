import {Link,useLocation} from '@tanstack/react-router';
import {Mail,HardHat,Settings,Star,PanelLeftClose,PanelLeftOpen,Landmark,Menu,X,ChevronDown,FlaskConical,CalendarDays,ChartNoAxesGantt,ClipboardCheck,Plus,UserCheck,CheckCircle2,Sun,Search,FileText,Coins,Users,Heart,Building2,MapPin,Network,Sparkles} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspace} from './context';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {getAppearance} from '../../../../web/appearance.js';
import {applyWorkspaceAppearance} from './appearance-adapter';
import {AssistantWidget} from './AssistantWidget';
import {OUTLOOK_MAIL_URL} from './outlook-links';
import {WorkspaceLogout} from './WorkspaceLogout';
import {useOrganizationModules} from './organization-modules-context';
import {CommandPaletteModal} from './CommandPaletteModal';
import {getCommissionConfig} from './commissionConfig';
import {ElectedWorkspaceLayout} from './ElectedWorkspaceLayout';
import {demoPeople,DemoPersonSelect} from './DemoPersonSelect';
import {MandatMonogram} from '@/components/MandatMonogram';
import {usesMunicipalExamples,workspaceAggregateProfileLabel,workspaceOrganizationName,workspaceDisplayName} from './workspace-presentation.mjs';
import {AppLauncherMenu} from './AppLauncherMenu';
import {initAccessibilityPreferences} from './AccessibilityDrawer';
import {workflowNavigationHref,workflowSection,workflowSections} from '../workflow/workflow-navigation.mjs';
import {workflowPresentation} from '../workflow/workflow-presentation.mjs';
import {useValidationDossiers} from '../workflow/validation/validationStore';
import './workflow-navigation.css';

const commissionModules:Record<string,string[]>={
 'commission-1':['finances_m57'],
 'commission-2':['enfance_ccas'],
 'commission-3':['urbanisme_ads','travaux_terrain'],
 'commission-4':['culture_associations','conseil_seances'],
};

export function Shell({children}:{children:ReactNode}){
 const {state,session,bootstrap,activeCommissionId,setActiveCommissionId,activeCommission,commissions,workProfileNotice}=useWorkspace();
 const {hasModule,organization}=useOrganizationModules();
 const {dossiers}=useValidationDossiers();
 const commissionCfg=getCommissionConfig(activeCommissionId);
 const isExample=usesMunicipalExamples(session);
 const publicDemo=session?.public_demo===true;
 const people=demoPeople(session,bootstrap);
 const person=people.find(item=>item.id===activeCommissionId);
 const organizationName=workspaceOrganizationName(session,state.organization,organization).replace(/^Ville de /i,'');
 const profileName=workspaceDisplayName(session,person?.name||commissionCfg.fullName||commissionCfg.greetingName,state.members)||'Votre compte';
 const aggregateProfileLabel=workspaceAggregateProfileLabel(session,bootstrap?.role,commissions.length>0);
 const selectedProfileLabel=activeCommissionId==='all'?aggregateProfileLabel:activeCommission?.name||'Profil de travail';
 const profileInitials=profileName.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase('fr');
 const visibleCommissions=commissions.filter(c=>{
  const req=commissionModules[c.id];
  if(!req)return true;
  return req.some(modKey=>hasModule(modKey));
 });
 const [isOrgMenuOpen,setIsOrgMenuOpen]=useState(false);
 const [isUserMenuOpen,setIsUserMenuOpen]=useState(false);
 const [isPaletteOpen,setIsPaletteOpen]=useState(false);
 const orgMenuRef=useRef<HTMLDivElement>(null);
 const userMenuRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const open=()=>setIsPaletteOpen(true);
  window.addEventListener('mayortech:open-palette',open);
  return()=>window.removeEventListener('mayortech:open-palette',open);
 },[]);
 useEffect(()=>{
  if(!isOrgMenuOpen&&!isUserMenuOpen)return;
  const onDown=(e:MouseEvent)=>{
   const target=e.target as Node|null;
   if(isOrgMenuOpen&&orgMenuRef.current&&!orgMenuRef.current.contains(target))setIsOrgMenuOpen(false);
   if(isUserMenuOpen&&userMenuRef.current&&!userMenuRef.current.contains(target))setIsUserMenuOpen(false);
  };
  const onKey=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){setIsOrgMenuOpen(false);setIsUserMenuOpen(false);}
  };
  document.addEventListener('mousedown',onDown);
  window.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('mousedown',onDown);window.removeEventListener('keydown',onKey);};
 },[isOrgMenuOpen,isUserMenuOpen]);
 const viewLocation=useLocation(),path=viewLocation.pathname;
 const circuitSection=workflowSection(path,viewLocation.searchStr);
 const showWorkflows=workflowPresentation(session,bootstrap?.access)!=='unavailable';
 const activeCircuitSection=showWorkflows?circuitSection:null;
 const [collapsed,setCollapsed]=useState(false);
 const [isMobileViewport,setIsMobileViewport]=useState(()=>typeof window!=='undefined'&&window.innerWidth<=640);
 const [railPreference,setRailCollapsed]=useState(() => {
  if (typeof window !== 'undefined') {
   const w = window.innerWidth;
   if (w >= 1024 && w <= 1280) return true;
  }
  return false;
 });
 const railCollapsed=railPreference&&!isMobileViewport;
 useEffect(()=>{
  const handleResize = () => {
   const w = window.innerWidth;
   setIsMobileViewport(w<=640);
   if (w >= 1024 && w <= 1280) {
    setRailCollapsed(true);
   }
  };
  handleResize();
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
 },[]);
 const [mobileOpen,setMobileOpen]=useState(false),[appearance,setAppearance]=useState(getAppearance()),[pendingProfileId,setPendingProfileId]=useState<string|null>(null),[profileError,setProfileError]=useState('');const aside=useRef<HTMLElement>(null),menu=useRef<HTMLButtonElement>(null);
 const profilePending=pendingProfileId!==null;
 const pendingPerson=people.find(item=>item.id===pendingProfileId);
 const profileStatus=pendingPerson&&pendingPerson.id!==activeCommissionId?`Ouverture de l’espace de ${pendingPerson.name}…`:'';
 const routeProject=/^\/(?:chantiers|project)\/([^/]+)/.exec(path)?.[1];const currentProjectId=state.projects.find(project=>project.id===routeProject||project.ref===routeProject)?.id;
 const mailbox=path==='/messagerie'||path.startsWith('/mail');
 useEffect(()=>{applyWorkspaceAppearance();initAccessibilityPreferences();},[]);
 useEffect(()=>{setMobileOpen(false);window.scrollTo({top:0});},[viewLocation.href]);
 useEffect(()=>{const handler=()=>setAppearance(getAppearance());window.addEventListener('travaux:appearance',handler);return()=>window.removeEventListener('travaux:appearance',handler);},[]);
 useEffect(()=>{const mq=window.matchMedia('(max-width:640px)');const update=()=>{if(aside.current)aside.current.inert=mq.matches&&!mobileOpen;};update();mq.addEventListener('change',update);return()=>mq.removeEventListener('change',update);},[mobileOpen]);
 useEffect(()=>{if(mobileOpen)aside.current?.querySelector<HTMLButtonElement>('button')?.focus();const key=(event:KeyboardEvent)=>{if(!mobileOpen)return;if(event.key==='Escape'){setMobileOpen(false);requestAnimationFrame(()=>menu.current?.focus());}if(event.key==='Tab'){const controls=Array.from(aside.current?.querySelectorAll<HTMLElement>('a,button,select')||[]).filter(x=>x.offsetWidth);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[mobileOpen]);
 async function changeProfile(id:string){
  if(profilePending||id===activeCommissionId)return;
  const startingHash=window.location.hash;
  let destination='#/';
  if(publicDemo&&(activeCircuitSection==='validation'||activeCircuitSection==='suivi')){
   const dossier=new URLSearchParams(viewLocation.searchStr).get('dossier')
    ||dossiers.find(item=>commissionCfg.allowedDossierIds.includes(item.id))?.id;
   if(dossier){
    const sectionPath=activeCircuitSection==='suivi'?'/workflows/suivi':'/workflows';
    destination=workflowNavigationHref(sectionPath,new URLSearchParams({dossier}).toString());
   }
  }
  setPendingProfileId(id);
  setProfileError('');
  try{
   await setActiveCommissionId(id);
   if(window.location.hash===startingHash&&startingHash!==destination)window.location.hash=destination;
   setMobileOpen(false);
  }catch(cause){
   setProfileError(cause instanceof Error?cause.message:'Enregistrez vos modifications avant de changer de profil.');
  }finally{setPendingProfileId(null);}
 }
 useEffect(()=>{
  (window as any).__mandat_set_profile=(id:string)=>changeProfile(id);
  return ()=>{delete (window as any).__mandat_set_profile;};
 },[activeCommissionId,profilePending,activeCircuitSection,viewLocation.searchStr,dossiers]);
 if(path.startsWith('/quick-sign')||path.startsWith('/suivi-public')||path.startsWith('/suivi/')||path.startsWith('/registre-public')){return <div className="min-h-screen bg-[#F7F7F5] p-0">{children}</div>;}
 const dossierLabel=commissionCfg.hasChantiers?'Chantiers':'Dossiers';
 const showPlanning=hasModule('travaux_terrain')&&(commissionCfg.hasChantiers||activeCommissionId==='all'||activeCommissionId==='elu-maire');
 const personControl=publicDemo?<DemoPersonSelect people={people} value={activeCommissionId} busy={profilePending} compact={isMobileViewport} onChange={changeProfile}/>:undefined;

 if(isExample&&activeCommissionId==='elu-maire'&&(path==='/'||path==='/today')){
  return <ElectedWorkspaceLayout
   activeCommissionId={activeCommissionId}
   onChangeProfile={changeProfile}
   commissions={visibleCommissions}
   projects={state.projects}
   organizationName={organizationName}
   profileName={profileName}
   personControl={personControl}
   profileError={profileError}
   profileStatus={profileStatus}
   showPlanning={showPlanning}
  />;
 }

 return <div className={`workspace ${collapsed?'nav-collapsed':''} ${railCollapsed?'nav-rail':''} ${mobileOpen?'mobile-open':''} ${activeCircuitSection?'workflow-navigation-shell':''}`}>
 {mobileOpen&&<button className="nav-scrim" aria-label="Fermer la navigation" onClick={()=>{setMobileOpen(false);requestAnimationFrame(()=>menu.current?.focus());}}/>}
 <aside ref={aside} className="sidebar flex flex-col h-screen" aria-label="Navigation principale">
  <Button className="close-mobile" variant="ghost" size="icon" aria-label="Fermer la navigation" onClick={()=>{setMobileOpen(false);requestAnimationFrame(()=>menu.current?.focus());}}><X/></Button>
  
  {/* Compact Brand Header with Clickable Commune Subtitle */}
  <div ref={orgMenuRef} className="px-3 pt-4 pb-2.5 border-b border-[#DDD7CB] relative">
   <Link to="/" aria-label="Mandat. - Accueil" className={`brand !p-0 !text-xl !gap-2.5 mb-1 ${railCollapsed ? "justify-center" : ""}`}>
    <MandatMonogram size={30} />
    {!railCollapsed && <span className="brand-title font-serif font-medium text-[20px] tracking-tight text-[#171614]">Mandat<span className="brand-dot text-[#172947]">.</span></span>}
   </Link>
   {!railCollapsed && (
    <button
     type="button"
     aria-expanded={isOrgMenuOpen}
     onClick={()=>setIsOrgMenuOpen(!isOrgMenuOpen)}
     className="w-full text-left flex items-center justify-between text-[11px] font-medium text-[#706B62] hover:text-[#171614] transition-colors py-0.5 cursor-pointer truncate"
     title={organizationName}
    >
     <span className="whitespace-nowrap font-medium text-[#4D4942]">{organizationName}</span>
     <ChevronDown size={13} className={`text-[#706B62] shrink-0 ml-1 transition-transform ${isOrgMenuOpen ? 'rotate-180' : ''}`} strokeWidth={1.4}/>
    </button>
   )}
   {isOrgMenuOpen&&(
    <div className="absolute top-full left-2 right-2 mt-1 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] p-1.5 z-50 text-xs animate-in fade-in duration-100 shadow-[0_12px_32px_rgba(23,22,20,0.08)]">
     <Link to="/parametres" search={{section:'modules'} as any} className="flex items-center gap-2 p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#4D4942] font-medium transition-colors" onClick={()=>setIsOrgMenuOpen(false)}>
      <Settings size={14} className="text-[#706B62]" strokeWidth={1.4}/><span>Modules & Périmètre</span>
     </Link>
    </div>
   )}
  </div>
  
  <div className="flex-1 overflow-y-auto pr-0.5 space-y-1">
   {!publicDemo&&(commissions.length>0||state.projects.length>0)&&(
    <div className="commission-selector px-3 py-2 border-b border-[#DDD7CB]">
     <label htmlFor="sidebar-commission-select" className="text-[11px] font-medium text-[#706B62] block mb-1">Profil actif</label>
     <select
      id="sidebar-commission-select"
      aria-label="Changer de profil de travail"
      value={activeCommissionId}
      disabled={profilePending}
      onChange={e=>void changeProfile(e.target.value)}
      className="w-full text-xs font-medium bg-[#FCFBF8] border border-[#DDD7CB] rounded-[2px] py-1.5 px-2 text-[#171614] cursor-pointer focus:outline-none focus:border-[#171614]"
     >
      <option value="all">{aggregateProfileLabel}</option>
      {isExample&&<option value="elu-maire">Camille Rivel · Maire</option>}
      {visibleCommissions.map(c=>{const cfg=getCommissionConfig(c.id);return <option key={c.id} value={c.id}>{cfg?.shortName || c.name}</option>;})}
     </select>
     {profileError&&<p className="form-error" role="alert">{profileError}</p>}
    </div>
   )}
   
   {/* Flat Navigation: 5 items maximum */}
   <nav className="main-nav" aria-label="Navigation principale">
    <Link
      to="/"
      className={path==='/'||path==='/today'?'active':''}
      aria-current={path==='/'||path==='/today'?'page':undefined}
      title="Accueil"
    >
     <Sun size={18}/>
     <span>Accueil</span>
    </Link>
    {showWorkflows&&<a
      href="#/workflows"
      className={activeCircuitSection?'active':''}
      aria-current={activeCircuitSection?'page':undefined}
      title="Circuits de validation"
    >
     <CheckCircle2 size={18}/>
     <span>Circuits</span>
    </a>}
    <Link
      to="/dossiers"
      className={path==='/dossiers'||path.startsWith('/chantiers')||path.startsWith('/project')?'active':''}
      aria-current={path==='/dossiers'||path.startsWith('/chantiers')||path.startsWith('/project')?'page':undefined}
      title={dossierLabel}
    >
     {commissionCfg.hasChantiers ? <HardHat size={18}/> : <FileText size={18}/>}
     <span>{dossierLabel}</span>
     <span className="nav-count tabular-nums">{state.projects.length}</span>
    </Link>
    {showPlanning&&<a href="#/planning?view=gantt" className={path==='/planning'?'active':''} aria-current={path==='/planning'?'page':undefined} title="Planning des chantiers">
     <ChartNoAxesGantt size={18} aria-hidden="true"/><span>Planning</span>
    </a>}
    {commissionCfg.hasChantiers&&<Link to="/actions" className={path==='/actions'?'active':''} aria-current={path==='/actions'?'page':undefined} title="Actions des chantiers">
     <ClipboardCheck size={18} aria-hidden="true"/><span>Actions</span>
    </Link>}
    {showPlanning&&commissionCfg.hasChantiers&&<Link to="/terrain" className={path==='/terrain'?'active':''} aria-current={path==='/terrain'?'page':undefined} title="Suivi terrain">
     <MapPin size={18} aria-hidden="true"/><span>Suivi terrain</span>
    </Link>}
    <Link
      to="/agenda"
      className={path==='/agenda'?'active':''}
      aria-current={path==='/agenda'?'page':undefined}
      title="Agenda"
    >
     <CalendarDays size={18}/>
     <span>Agenda</span>
    </Link>
    {hasModule('conseil_seances')&&<Link
      to="/seances"
      className={path==='/seances'?'active':''}
      aria-current={path==='/seances'?'page':undefined}
      title="Séances du Conseil & Délais CGCT"
    >
     <Landmark size={18} aria-hidden="true"/>
     <span>Conseil</span>
    </Link>}
    {hasModule('ai_assistant')&&<Link
      to="/assistant"
      className={path==='/assistant'?'active':''}
      aria-current={path==='/assistant'?'page':undefined}
      title="Copilote IA & Studio juridique"
    >
     <Sparkles size={18} aria-hidden="true"/>
     <span>Copilote IA</span>
    </Link>}
    <a href={OUTLOOK_MAIL_URL} target="_blank" rel="noopener noreferrer" title="Ouvrir Outlook dans un nouvel onglet">
     <Mail size={18}/><span>Outlook</span>
    </a>
    {(publicDemo||bootstrap?.access?.published_organigramme===true)&&<Link to="/organigramme" className={path==='/organigramme'?'active':''} aria-current={path==='/organigramme'?'page':undefined} title="Organigramme">
     <Network size={18} aria-hidden="true"/><span>Organigramme</span>
    </Link>}
   </nav>
  </div>

  {/* Compact Bottom: Settings + User Profile Card */}
  <div ref={userMenuRef} className="sidebar-bottom pt-2 border-t border-[#DDD7CB] relative">
   <Link
     to="/parametres"
     className={path.includes('parametres')||path.includes('settings')?'settings-link active':'settings-link'}
     aria-current={path.includes('parametres')||path.includes('settings')?'page':undefined}
     title="Paramètres"
   >
    <Settings size={17} strokeWidth={1.4}/>
    <span>Paramètres</span>
   </Link>
   
   {!publicDemo&&<>
   {/* Popover on user card click */}
   {isUserMenuOpen && (
    <div className="absolute bottom-full left-2 right-2 mb-2 bg-[#FCFBF8] border border-[#DDD7CB] rounded-[4px] shadow-[0_12px_32px_rgba(23,22,20,0.08)] p-2 z-50 text-xs space-y-1 animate-in fade-in duration-100">
     <div className="px-2 py-1.5 border-b border-[#DDD7CB] mb-1">
      <p className="font-medium text-[#171614] truncate">{profileName}</p>
      <p className="text-[10px] text-[#706B62] truncate">{selectedProfileLabel}</p>
     </div>
     {session?.demo && session?.auth_required !== true && (
      <div className="flex items-center gap-2 p-2 text-[#706B62] text-[11px]">
       <FlaskConical size={14} className="text-[#945A14]" strokeWidth={1.4} />
       <span>Mode démonstration</span>
      </div>
     )}
     {commissions.length>1&&(
      <Link to="/profils" className="flex items-center gap-2 p-2 rounded-[2px] hover:bg-[#ECE7DC] text-[#171614] font-medium transition-colors" onClick={()=>setIsUserMenuOpen(false)}>
       <UserCheck size={14} className="text-[#706B62]" aria-hidden="true" />
       <span>Changer de profil</span>
      </Link>
     )}
     <div className="border-t border-[#DDD7CB] pt-1">
      <WorkspaceLogout />
     </div>
    </div>
   )}

   {/* User profile toggle */}
   <button
    type="button"
    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
    aria-expanded={isUserMenuOpen}
    title={profileName}
    className="profile w-full flex items-center gap-2.5 p-2 border-t border-[#DDD7CB] hover:bg-[#ECE7DC] transition-colors text-left cursor-pointer"
   >
    <span className="avatar small font-semibold shrink-0" aria-hidden="true" style={{backgroundColor: '#ECE7DC', color: '#171614'}}>
     {profileInitials}
    </span>
    <div className="min-w-0 flex-1">
     <strong className="text-xs font-medium text-[#171614] block truncate">{profileName}</strong>
     <small className="text-[10px] text-[#706B62] block truncate">{isExample?(commissionCfg.poleSublabel||commissionCfg.shortName):selectedProfileLabel}</small>
    </div>
    <ChevronDown size={14} className={`text-[#706B62] shrink-0 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} strokeWidth={1.4} />
   </button>
   </>}
  </div>
 </aside>

  <div className="workspace-main" inert={mobileOpen?true:undefined}>
   <header className={`topbar h-[52px] px-4 flex items-center justify-between gap-2 border-b border-[#DDD7CB] bg-[#FCFBF8] ${activeCircuitSection?'workflow-topbar':''}`}>
      <div className="breadcrumb flex items-center gap-2 min-w-0 workflow-location">
       <Button ref={menu} className="mobile-menu" variant="ghost" size="icon" aria-label="Ouvrir la navigation" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><Menu size={18}/></Button>
       <Button
         className="collapse-menu"
         variant="ghost"
         size="icon"
         aria-label={railCollapsed ? 'Agrandir la navigation' : 'Réduire en rail'}
         title={railCollapsed ? 'Agrandir la navigation' : 'Réduire en rail d’icônes'}
         onClick={() => setRailCollapsed(!railCollapsed)}
       >
         {railCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
       </Button>
       {!activeCircuitSection&&<span className="text-xs font-medium text-[#171614] truncate">
         {circuitSection?'Circuits':path==='/'||path==='/today'?'Accueil':path==='/profils'?'Profils de travail':path==='/connexions'?'Connexions':path==='/connexion'?'Connexion':path==='/organigramme'?'Organigramme':path.startsWith('/terrain')?'Suivi terrain':path==='/planning'?'Planning':path.startsWith('/agenda')?'Agenda':path.startsWith('/seances')?'Conseil municipal':mailbox?'Messagerie':path==='/actions'?'Actions':path==='/assistant'?'Assistant':path.startsWith('/review')?'À vérifier':path.includes('parametres')||path.includes('settings')?'Paramètres':dossierLabel}
       </span>}
      </div>

      {activeCircuitSection&&<nav className="workflow-section-nav" aria-label="Sections des circuits">
       {workflowSections.map(({id,path:destination,label})=><a key={id} href={workflowNavigationHref(destination,viewLocation.searchStr)} aria-current={id===activeCircuitSection?'page':undefined}>{label}</a>)}
      </nav>}

      <div className="flex items-center gap-2 min-w-0 workflow-tools">
       {personControl}
       <AppLauncherMenu/>
       <button
         type="button"
         onClick={()=>setIsPaletteOpen(true)}
         className="flex items-center gap-2 px-3 py-1.5 bg-[#FCFBF8] hover:bg-[#ECE7DC] border border-[#DDD7CB] rounded-[2px] text-xs text-[#4D4942] transition-colors cursor-pointer"
         aria-label="Rechercher"
         title="Recherche universelle & Assistant (⌘K)"
       >
         <Search size={14} className="text-[#706B62] shrink-0" strokeWidth={1.4} />
         <span className="hidden sm:inline">Rechercher</span>
         <kbd className="hidden sm:inline-block px-1.5 py-0.2 bg-[#F4F1EA] border border-[#DDD7CB] rounded-[2px] text-[10px] font-mono font-medium text-[#706B62]">
           ⌘K
         </kbd>
       </button>
      </div>
   </header>
  {publicDemo&&profileError&&<p className="work-profile-notice" role="alert">{profileError}</p>}
  {profileStatus&&<p className="work-profile-notice" role="status">{profileStatus}</p>}
  {workProfileNotice&&<p className="work-profile-notice" role="status">{workProfileNotice}</p>}
  {children}
  
  {/* Mobile Bottom Navigation */}
  <nav className="mobile-nav" aria-label="Navigation rapide">
   <Link to="/" className={path==='/'||path==='/today'?'active':''} aria-current={path==='/'||path==='/today'?'page':undefined}><Sun size={20}/><span>Accueil</span></Link>
   {showPlanning?<a href="#/planning?view=gantt" className={path==='/planning'?'active':''} aria-current={path==='/planning'?'page':undefined}><ChartNoAxesGantt size={20}/><span>Planning</span></a>:showWorkflows&&<a href="#/workflows" className={activeCircuitSection?'active':''} aria-current={activeCircuitSection?'page':undefined}><CheckCircle2 size={20}/><span>Circuits</span></a>}
   <Link to="/dossiers" className={path==='/dossiers'||path.startsWith('/chantiers')||path.startsWith('/project')?'active':''} aria-current={path==='/dossiers'||path.startsWith('/chantiers')||path.startsWith('/project')?'page':undefined}>{commissionCfg.hasChantiers ? <HardHat size={20}/> : <FileText size={20}/>}<span>{dossierLabel}</span></Link>
   <a href={OUTLOOK_MAIL_URL} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir Outlook dans un nouvel onglet"><Mail size={20}/><span>Outlook</span></a>
  </nav>
 </div>
 {hasModule('ai_assistant')&&<AssistantWidget projectId={currentProjectId}/>}
 <CommandPaletteModal isOpen={isPaletteOpen} onClose={()=>setIsPaletteOpen(false)}/>
</div>;
}
