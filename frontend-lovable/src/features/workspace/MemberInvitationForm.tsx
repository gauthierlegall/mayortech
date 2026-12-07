import {useState,type FormEvent} from 'react';
import {UserPlus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog';
import {useWorkspace} from './context';

export function MemberInvitationForm({onChanged}:{onChanged:()=>Promise<unknown>}){
 const {api}=useWorkspace();
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
 const [sent,setSent]=useState(false),[error,setError]=useState('');

 async function invite(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy)return;
  const form=new FormData(event.currentTarget);
  setBusy(true);
  setError('');
  try{
   await api.inviteMember({
    given_name:String(form.get('given_name')??'').trim(),
    family_name:String(form.get('family_name')??'').trim(),
    email:String(form.get('email')??'').trim(),
   });
   setSent(true);
   await onChanged().catch(()=>{});
  }catch(cause){
   setError(cause instanceof Error?cause.message:'L’invitation n’a pas pu être envoyée.');
  }finally{setBusy(false);}
 }

 return <Dialog open={open} onOpenChange={next=>{if(!busy){setOpen(next);setSent(false);setError('');}}}>
  <DialogTrigger asChild><Button type="button" variant="outline"><UserPlus size={16}/>Inviter un membre</Button></DialogTrigger>
  <DialogContent>
   <DialogHeader>
    <DialogTitle>Inviter un membre</DialogTitle>
    <DialogDescription>La personne a 24 heures pour vérifier son email, choisir son mot de passe et configurer la double authentification. Pour renvoyer un lien expiré, utilisez la même adresse.</DialogDescription>
   </DialogHeader>
   {sent
    ?<><p role="status">Lien d’activation envoyé. Retrouvez le compte et ses droits dans Membres.</p><DialogFooter><Button type="button" onClick={()=>{setOpen(false);setSent(false);}}>Terminer</Button></DialogFooter></>
    :<form onSubmit={invite} className="space-y-4">
     <label className="block">Prénom<input className="block w-full" name="given_name" autoComplete="given-name" maxLength={80} required/></label>
     <label className="block">Nom<input className="block w-full" name="family_name" autoComplete="family-name" maxLength={80} required/></label>
     <label className="block">Adresse email professionnelle<input className="block w-full" name="email" type="email" autoComplete="email" maxLength={254} required/></label>
     {error&&<p role="alert" className="form-error">{error}</p>}
     <DialogFooter><Button type="submit" disabled={busy}>{busy?'Envoi en cours…':'Envoyer l’invitation'}</Button></DialogFooter>
    </form>}
  </DialogContent>
 </Dialog>;
}
