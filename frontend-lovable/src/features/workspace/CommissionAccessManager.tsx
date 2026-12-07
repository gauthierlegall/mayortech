import {useEffect,useRef,useState,type FormEvent,type RefObject} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogTitle,DialogTrigger} from '@/components/ui/dialog';
import {commissionAccessDto,persistCommissionAssignment} from './access-management-model.mjs';
import type {AccessMember,MemberRole} from './MemberAccessManager';
import {useWorkspace} from './context';

type AssignmentRole = MemberRole|'none';
type Commission = {id:string;name:string};
type CommissionRoster = {commission_id:string;revision:number;items:{id:string;role:MemberRole}[]};

const roles:Record<AssignmentRole,string> = {
 none:'Sans affectation',reader:'Lecteur',editor:'Éditeur',admin:'Administrateur de la commission',
};
const message=(failure:unknown)=>failure instanceof Error?failure.message:'Les affectations ne peuvent pas être chargées. Réessayez.';

export function CommissionAccessManager({members,onChanged}:{members:AccessMember[];onChanged:()=>Promise<void>}){
 const [open,setOpen]=useState(false);
 const saving=useRef(false);
 return <Dialog open={open} onOpenChange={next=>{if(!saving.current)setOpen(next);}}>
  <DialogTrigger asChild><Button variant="outline" size="sm">Affecter à une commission</Button></DialogTrigger>
  <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
   <DialogTitle>Affecter à une commission</DialogTitle>
   <DialogDescription>Choisissez le rôle d’un membre actif pour une commission de votre organisation.</DialogDescription>
   {open&&<CommissionAssignmentForm members={members} saving={saving} onChanged={onChanged}/>}
  </DialogContent>
 </Dialog>;
}

function CommissionAssignmentForm({members,saving,onChanged}:{
 members:AccessMember[];saving:RefObject<boolean>;onChanged:()=>Promise<void>;
}){
 const {api,session}=useWorkspace();
 const [commissionId,setCommissionId]=useState('');
 const [memberId,setMemberId]=useState('');
 const [draft,setDraft]=useState<{role:AssignmentRole;revision:number}|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 const [mustReload,setMustReload]=useState(false);
 const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const scopeKey=['mandat','commission-affectation',session?.actor?.tenant_id,session?.actor?.actor_id];
 const commissions=useQuery({
  queryKey:[...scopeKey,'commissions'],retry:false,refetchOnWindowFocus:false,
  queryFn:async():Promise<Commission[]>=>{
   const response=await api.commissions();
   if(!Array.isArray(response?.items)||response.items.some((item:Commission)=>
    typeof item?.id!=='string'||!item.id||typeof item.name!=='string'||!item.name)){
    throw Error('La liste des commissions ne peut pas être lue.');
   }
   return response.items;
  },
 });
 const roster=useQuery({
  queryKey:[...scopeKey,'membres',commissionId],enabled:Boolean(commissionId),retry:false,refetchOnWindowFocus:false,
  queryFn:async():Promise<CommissionRoster>=>commissionAccessDto(await api.commissionMembers(commissionId),commissionId),
 });
 const eligible=members.filter(member=>member.active===true);
 const member=eligible.find(candidate=>candidate.id===memberId);
 const currentRole=roster.data?.items.find(candidate=>candidate.id===memberId)?.role??'none';
 const revisionChanged=Boolean(draft&&roster.data&&draft.revision!==roster.data.revision);
 const displayedRole=draft?.role??currentRole;
 const canSave=Boolean(member&&roster.data&&draft&&draft.role!==currentRole&&!busy&&!roster.isFetching&&!roster.error&&!mustReload&&!revisionChanged);

 function clearDraft(){
  setDraft(null);
  setError('');
  setNotice('');
 }

 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!canSave||saving.current||!member||!roster.data||!draft)return;
  saving.current=true;
  setBusy(true);
  setError('');
  setNotice('');
  try{
   const saved=await persistCommissionAssignment(api,roster.data,member,draft.role,()=>{
    if(!active.current)throw Error('L’accès actif a changé.');
   });
   if(!active.current)return;
   setDraft(null);
   setNotice(saved.removed?'Affectation retirée.':'Affectation enregistrée.');
   const loaded=await roster.refetch();
   if(loaded.isError&&active.current)setMustReload(true);
   try{await onChanged();}catch{if(active.current)setError('Le rôle a été enregistré. Actualisez les membres pour retrouver leurs accès.');}
  }catch(failure){
   if(active.current){
    setError(message(failure));
    setMustReload(true);
   }
  }finally{
   saving.current=false;
   if(active.current)setBusy(false);
  }
 }

 if(commissions.isPending)return <p role="status">Chargement des commissions…</p>;
 if(commissions.error)return <>
  <p className="form-error" role="alert">{message(commissions.error)}</p>
  <Button type="button" variant="outline" onClick={()=>void commissions.refetch()}>Réessayer</Button>
 </>;
 if(!commissions.data.length)return <p>Aucune commission disponible.</p>;
 if(!eligible.length)return <p>Autorisez d’abord l’accès d’un membre pour pouvoir l’affecter.</p>;

 return <form className="access-member-form grid gap-3" aria-busy={busy} onSubmit={event=>void save(event)}>
  <label className="access-role-field">Commission
   <select value={commissionId} disabled={busy} onChange={event=>{setCommissionId(event.target.value);clearDraft();setMustReload(false);}}>
    <option value="">Choisir une commission</option>
    {commissions.data.map(commission=><option key={commission.id} value={commission.id}>{commission.name}</option>)}
   </select>
  </label>
  <label className="access-role-field">Membre
   <select value={memberId} disabled={busy} onChange={event=>{setMemberId(event.target.value);clearDraft();}}>
    <option value="">Choisir un membre actif</option>
    {eligible.map(candidate=><option key={candidate.id} value={candidate.id}>{candidate.display_name}{candidate.email?' · '+candidate.email:''}</option>)}
   </select>
  </label>
  {commissionId&&roster.isFetching&&<p role="status">Chargement des affectations…</p>}
  {member&&roster.data&&<label className="access-role-field">Rôle dans la commission
   <select value={displayedRole} disabled={busy||roster.isFetching||Boolean(roster.error)||mustReload||revisionChanged} onChange={event=>{
    setDraft({role:event.target.value as AssignmentRole,revision:roster.data!.revision});
    setNotice('');
   }}>
    {(Object.keys(roles) as AssignmentRole[]).map(role=><option key={role} value={role}
     disabled={member.role==='reader'&&(role==='editor'||role==='admin')}>{roles[role]}</option>)}
   </select>
  </label>}
  {notice&&<p role="status">{notice}</p>}
  {(error||roster.error||revisionChanged)&&<p className="form-error" role="alert">
   {error||(roster.error?message(roster.error):'Les affectations ont changé. Rechargez-les avant de confirmer.')}
  </p>}
  <div className="access-row-actions">
   <Button type="submit" disabled={!canSave}>{draft?.role==='none'?'Retirer l’affectation':'Enregistrer l’affectation'}</Button>
   {commissionId&&(mustReload||revisionChanged||roster.error)&&<Button type="button" variant="outline" disabled={busy||roster.isFetching}
    onClick={()=>{clearDraft();setMustReload(false);void roster.refetch();}}>Recharger les affectations</Button>}
  </div>
 </form>;
}
